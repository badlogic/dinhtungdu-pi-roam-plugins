// The project's sessions as the server sees and moves them: which there are, and in and out of the Archive. Every step
// begins by finding the session in the project: nothing here reaches outside it. Server code; it checks no caller.
import {
	type Ctx,
	type PiRoamPrincipal,
	sessionOf,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { SessionPresence, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { RuleError } from "./rules.ts";
import type { Task } from "./shapes.ts";
import type { Known } from "./stored.ts";
import type { Session } from "./work.ts";

type Server = Ctx<PiRoamPrincipal>;
export type Found = { readonly session: WorkspaceId; readonly name: string; readonly parent: WorkspaceId };

/** How deep places lie in one another, at most. */
const DEEP = 20;

const OUTSIDE = "There is no such session in this project.";

/** A live session anywhere in `project`; refused for any other place, there or not. */
export async function sessionIn(project: WorkspaceId, session: WorkspaceId, ctx: Server): Promise<Found> {
	let found: Found | undefined;
	let at: WorkspaceId | null = session;
	for (let step = 0; at !== null && step < DEEP; step++) {
		const info = await infoOf(at, ctx);
		if (info === undefined) break;
		if (step === 0) {
			if (info.kind !== SessionWorkspace.name || info.parent === null) break;
			found = { session, name: info.name, parent: info.parent };
		} else if (at === project) return found as Found;
		at = info.parent;
	}
	throw new RuleError(OUTSIDE);
}

async function infoOf(workspace: WorkspaceId, ctx: Server) {
	try {
		return (await ctx.get(Workspace, { workspace })).info.value;
	} catch {
		// Gone, archived, or never there.
		return undefined;
	}
}

/** Every live session of the project and where it is, the last used first. */
export async function liveIn(
	project: WorkspaceId,
	tasks: readonly Task[],
	ctx: Server,
): Promise<(Session & { readonly parent: WorkspaceId })[]> {
	const pieces = new Map(tasks.map(({ session, id }) => [session as string | null, id]));
	const all: (Session & { readonly parent: WorkspaceId })[] = [];
	const below = async (workspace: WorkspaceId, depth: number): Promise<void> => {
		const children = await (await ctx.get(Workspace, { workspace })).children.watch(ctx);
		const { rows } = children.value;
		await children.stop();
		for (const { workspace: child, kind, name, leaf, presence } of rows) {
			if (kind !== SessionWorkspace.name) {
				if (!leaf && depth < DEEP) await below(child, depth + 1);
			} else if (presence.kind === "present") {
				const { attention, touchedAt } = presence;
				const state = attention === "needs-you" ? "needs" : attention === "none" ? "idle" : attention;
				all.push({
					session: child,
					parent: workspace,
					name,
					state,
					at: touchedAt,
					piece: pieces.get(child) ?? null,
				});
			}
		}
	};
	await below(project, 0);
	return all.sort((a, b) => b.at - a.at);
}

/** Puts a session in the Archive, or takes it out. */
async function setArchived({ session, parent }: Found, archived: boolean, ctx: Server): Promise<void> {
	const move = withTicks(await ctx.get(Workspace, { workspace: parent }), "move");
	if (move === undefined) throw new Error("tasks: the server may move sessions");
	await move.archiveWorkspace({ workspace: session, archived }, ctx);
}

export const putAway = (found: Found, ctx: Server) => setArchived(found, true, ctx);

/** Takes a session the project knows out of the Archive; refused for any other, and for one that isn't in it. */
export async function bringBack(known: readonly Known[], session: WorkspaceId, ctx: Server): Promise<Found> {
	const found = known.find((one) => one.session === session);
	if (found === undefined || !(await areArchived([session], ctx)).has(session))
		throw new RuleError("There is no such session in this project's Archive.");
	await setArchived(found, false, ctx);
	return { session, name: found.name, parent: found.parent };
}

/** Which of `sessions` are in the Archive. */
export async function areArchived(sessions: readonly WorkspaceId[], ctx: Server): Promise<ReadonlySet<string>> {
	if (sessions.length === 0) return new Set();
	const all = await (await ctx.get(Things, {})).archivedOf({ workspaces: [...sessions] }, ctx);
	return new Set(all.filter((one) => one.archived).map((one) => one.workspace));
}

export async function rename({ session }: Pick<Found, "session">, name: string, ctx: Server): Promise<void> {
	await withTicks(await ctx.get(Workspace, { workspace: session }), "rename")?.setName({ name }, ctx);
}

/** Whether the session's agent is at it now, what waits for it included. */
export async function isAtWork(session: WorkspaceId, ctx: Server): Promise<boolean> {
	const activity = await (await ctx.get(Workspace, { workspace: session })).activity?.watch(ctx);
	if (activity === undefined) return false;
	const { attention } = activity.value;
	await activity.stop();
	return attention === "working";
}

/** Whether a person has the session open now. */
export const isOpen = async (session: WorkspaceId, ctx: Server): Promise<boolean> =>
	(await ctx.get(SessionPresence, { session: sessionOf(session) })).count.value > 0;
