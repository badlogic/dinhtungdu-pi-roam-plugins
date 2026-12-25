// What a trusted conversation does with its project's sessions, for the person and without asking them: each step is
// checked against the project here, and leaves a line in the conversation. Nothing in it deletes, shares or gives a role.
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	type PiRoamPrincipal,
	reportError,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { delivered } from "./deliver.ts";
import { type Did, ToldEntry } from "./entries.ts";
import { Lines } from "./lines.ts";
import { areArchived, bringBack, type Found, isAtWork, liveIn, putAway, rename, sessionIn } from "./places.ts";
import { tasksPlugin } from "./plugin.ts";
import { RuleError } from "./rules.ts";
import type { Task } from "./shapes.ts";
import type { Known } from "./stored.ts";
import type { Handled, Session, Told, When } from "./work.ts";
import { Worktrees } from "./worktrees.ts";

type Server = Ctx<PiRoamPrincipal>;

export type Project = {
	readonly project: WorkspaceId;
	readonly tasks: readonly Task[];
	readonly conversation: WorkspaceId | null;
	/** The sessions the project has seen, those in the Archive among them. */
	readonly known: readonly Known[];
	/** Whether a session is a project's conversation, this one's or that of a project in it. */
	readonly leads: (session: WorkspaceId, ctx: Server) => Promise<boolean>;
};

const LEADS = "It is a project's conversation.";

/** How long a session asked to stop may take to (ms). */
const STOPPING = 15_000;

const words = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Leaves a line in `conversation` about what was done, behind whoever asked. */
export function note({ host }: Pick<ServerRuntime, "host">, conversation: WorkspaceId | null, did: Did, id: string) {
	if (conversation === null || did.sessions.length === 0) return;
	void host
		.root(
			async (ctx) =>
				void (await (await ctx.get(Lines, { session: sessionOf(conversation) })).write({ id, data: did }, ctx)),
			BACKGROUND_CONTEXT,
		)
		.catch((error: unknown) => reportError("tasks: saying what was done", error));
}

export const line = (
	did: Did["did"],
	sessions: readonly (Found & { readonly was?: string })[],
	finished = false,
): Did => ({
	did,
	finished,
	sessions: sessions.map(({ session, parent, name, was }) => ({ session, parent, name, was: was ?? "" })),
});

export async function sessions({ project, tasks, known }: Project, archived: boolean, ctx: Server): Promise<Session[]> {
	if (!archived) return (await liveIn(project, tasks, ctx)).map(({ parent: _parent, ...session }) => session);
	const away = await areArchived(
		known.map(({ session }) => session),
		ctx,
	);
	const pieces = new Map(tasks.map(({ session, id }) => [session as string | null, id]));
	return known
		.filter(({ session }) => away.has(session))
		.map(({ session, name, at }) => ({
			session,
			name,
			state: "archived" as const,
			at,
			piece: pieces.get(session) ?? null,
		}))
		.sort((a, b) => b.at - a.at);
}

/** What keeps a session from the Archive, in words; `undefined`: nothing does. */
export async function keeps(tasks: readonly Task[], session: WorkspaceId, ctx: Server): Promise<string | undefined> {
	const piece = tasks.find((task) => task.session === session);
	if (piece !== undefined && piece.state !== "done" && piece.state !== "stopped")
		return `It does piece ${piece.id}, which is still open: stop it, or mark it done, first.`;
	try {
		const { dirty, ahead } = await (await ctx.get(Worktrees, {})).standing({ session: sessionOf(session) }, ctx);
		if (dirty === 0 && ahead === 0) return undefined;
		const held = [
			...(dirty > 0 ? [`${dirty === 1 ? "1 file" : `${dirty} files`} not committed`] : []),
			...(ahead > 0 ? [`${ahead === 1 ? "1 commit" : `${ahead} commits`} not on the main branch`] : []),
		];
		return `Its copy of the project has ${held.join(" and ")}.`;
	} catch (error) {
		return `What is in its copy of the project couldn't be seen: ${words(error)}`;
	}
}

/** Archives those of `sessions` that nothing keeps; `stop`: also ones at work, which are stopped first. */
export async function archive(
	project: Project,
	{ sessions, stop }: { readonly sessions: readonly WorkspaceId[]; readonly stop: boolean },
	ctx: Server,
): Promise<{ readonly handled: Handled; readonly moved: readonly Found[] }> {
	const moved: Found[] = [];
	const left: Handled["left"] = [];
	for (const session of new Set(sessions)) {
		let name = "";
		try {
			const found = await sessionIn(project.project, session, ctx);
			name = found.name;
			if (await project.leads(session, ctx)) throw new RuleError(LEADS);
			if (await isAtWork(session, ctx)) {
				if (!stop) throw new RuleError("It is at work. Only if the person named it: again with `stop: true`.");
				await stopped(session, ctx);
			}
			const why = await keeps(project.tasks, session, ctx);
			if (why !== undefined) throw new RuleError(why);
			await putAway(found, ctx);
			moved.push(found);
		} catch (error) {
			left.push({ session, name, why: words(error) });
		}
	}
	return { handled: { done: moved.map(({ session, name }) => ({ session, name })), left }, moved };
}

/** Stops the session's agent and sees that it did. */
async function stopped(session: WorkspaceId, ctx: Server): Promise<void> {
	await (await ctx.get(SessionControl, { session: sessionOf(session) })).stop({}, ctx);
	for (const from = Date.now(); Date.now() - from < STOPPING; ) {
		if (!(await isAtWork(session, ctx))) return;
		await new Promise((resolve) => setTimeout(resolve, 200));
	}
	throw new RuleError("It was asked to stop and is still at it. Try again in a moment.");
}

export async function restore(
	{ known }: Project,
	sessions: readonly WorkspaceId[],
	ctx: Server,
): Promise<{ readonly handled: Handled; readonly moved: readonly Found[] }> {
	const moved: Found[] = [];
	const left: Handled["left"] = [];
	for (const session of new Set(sessions))
		try {
			moved.push(await bringBack(known, session, ctx));
		} catch (error) {
			left.push({ session, name: "", why: words(error) });
		}
	return { handled: { done: moved.map(({ session, name }) => ({ session, name })), left }, moved };
}

export async function renamed(
	{ project, leads }: Project,
	{ session, name }: { readonly session: WorkspaceId; readonly name: string },
	ctx: Server,
): Promise<Found & { readonly was: string }> {
	const found = await sessionIn(project, session, ctx);
	if (await leads(session, ctx)) throw new RuleError(LEADS);
	await rename(found, name, ctx);
	return { ...found, name, was: found.name };
}

/** Says something to a session that does no piece of the project's work. */
export async function say(
	{ project, leads }: Project,
	{ session, text, when }: { readonly session: WorkspaceId; readonly text: string; readonly when: When },
	ctx: Server,
): Promise<{ readonly found: Found; readonly told: Told }> {
	const found = await sessionIn(project, session, ctx);
	if (await leads(session, ctx)) throw new RuleError(LEADS);
	const control = await ctx.get(SessionControl, { session: sessionOf(session) });
	const author = { kind: "plugin", plugin: tasksPlugin.name, name: "Project" } as const;
	const entry = { kind: ToldEntry.kind, data: { text: text.slice(0, 4_000) } };
	const requestId = `say:${crypto.randomUUID()}`;
	const send = (whenBusy: "steer" | "followUp") => control.send({ text, author, requestId, whenBusy, entry }, ctx);
	return { found, told: await delivered(session, when, send, ctx) };
}

export async function interrupt({ project, leads }: Project, session: WorkspaceId, ctx: Server) {
	const found = await sessionIn(project, session, ctx);
	if (await leads(session, ctx)) throw new RuleError(LEADS);
	const { stopped } = await (await ctx.get(SessionControl, { session: sessionOf(session) })).stop({}, ctx);
	return { found, stopped };
}
