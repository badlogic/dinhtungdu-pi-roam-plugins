// Making a session of a topic and telling it something, for the lessons people open and for the note's keeper.
import {
	type Ctx,
	forbidden,
	type Host,
	type PersonId,
	type PiRoamPrincipal,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { InputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import type { FromNote, StudyStart, TopicId } from "./contract.ts";
import { messages } from "./messages.ts";
import { TutorSessions } from "./sessions.ts";

/** What a session is told: the agent's text, what the transcript shows of it, and an id a retry repeats. */
export type Said = {
	readonly text: string;
	readonly entry: { readonly kind: string; readonly data: StudyStart | FromNote };
	readonly id: string;
};

/** Makes session `name` of `topic` in `workspace` for `person`; refused where a new session has no model. */
export async function makeSession(
	{ topic, workspace, name, person }: { topic: TopicId; workspace: WorkspaceId; name: string; person: PersonId },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<WorkspaceId> {
	if ((await nearestDefaults(workspace, ctx)).model === null)
		throw forbidden("tutor: no default model", { message: messages.message("noModel") });
	const by = { kind: "person", person } as const;
	const things = await ctx.get(Things, {});
	const { workspace: made } = await makeWorkspace(things, SessionWorkspace, { workspace, name, input: {}, by }, ctx);
	await (await ctx.get(TutorSessions, {})).add({ session: sessionOf(made), topic }, ctx);
	return made;
}

/** Whether `session` is there and not archived. */
export async function isLive(session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const [state] = await (await ctx.get(Things, {})).archivedOf({ workspaces: [session] }, ctx);
	return state?.archived === false;
}

/**
 * Tells `session`'s agent something. `author`: the learner for what they press themselves; the plugin for what it does
 * by itself, so nobody is told of the answer as one they wait for.
 */
export async function tell(
	host: Pick<Host<PiRoamPrincipal>, "root">,
	session: WorkspaceId,
	author: Extract<InputAuthor, { readonly kind: "person" | "plugin" }>,
	{ text, entry, id }: Said,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	await host.root(
		async (root) =>
			(await root.get(SessionControl, { session: sessionOf(session) })).send(
				{ text, author, entry, requestId: id, whenBusy: "followUp" },
				root,
			),
		ctx,
	);
}
