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
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import type { FromNote, StudyStart } from "./contract.ts";
import { messages } from "./messages.ts";

/** What a session is told: the agent's text, what the transcript shows of it, and an id a retry repeats. */
export type Said = {
	readonly text: string;
	readonly entry: { readonly kind: string; readonly data: StudyStart | FromNote };
	readonly id: string;
};

/** Makes session `name` in `workspace` for `person`; refused where a new session has no model. */
export async function makeSession(
	{ workspace, name, person }: { workspace: WorkspaceId; name: string; person: PersonId },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<WorkspaceId> {
	if ((await nearestDefaults(workspace, ctx)).model === null)
		throw forbidden("tutor: no default model", { message: messages.message("noModel") });
	const by = { kind: "person", person } as const;
	return (await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, { workspace, name, input: {}, by }, ctx))
		.workspace;
}

/** Whether `session` is there and not archived. */
export async function isLive(session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const [state] = await (await ctx.get(Things, {})).archivedOf({ workspaces: [session] }, ctx);
	return state?.archived === false;
}

/** Tells `session`'s agent something as the learner. */
export async function tell(
	host: Pick<Host<PiRoamPrincipal>, "root">,
	session: WorkspaceId,
	by: { readonly person: PersonId; readonly name: string },
	{ text, entry, id }: Said,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	await host.root(
		async (root) =>
			(await root.get(SessionControl, { session: sessionOf(session) })).send(
				{ text, author: { kind: "person", ...by }, entry, requestId: id, whenBusy: "followUp" },
				root,
			),
		ctx,
	);
}
