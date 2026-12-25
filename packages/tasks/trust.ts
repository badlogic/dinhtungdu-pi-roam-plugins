// Whether a project's conversation may manage the project's sessions on its own: what the person set, and that nobody
// gets by it what they couldn't do themselves. Everyone who can write in the conversation can ask it for things, so it is
// trusted only while each of them is Admin of the project.
import { type Ctx, PI_WORKSPACE, type PiRoamPrincipal, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { callerKey, People, RolePersons, SessionAccess, Things } from "@earendil-works/pi-roam/v1/server";
import type { Trust } from "./contract.ts";

/** Asked as the server. */
export async function trustOf(
	{
		project,
		conversation,
		on,
	}: { readonly project: WorkspaceId; readonly conversation: WorkspaceId | null; readonly on: boolean },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Trust> {
	if (!on || conversation === null) return { on, works: on, why: [] };
	const things = await ctx.get(Things, {});
	const people = await ctx.get(People, {});
	const all = await ctx.get(RolePersons, { workspace: PI_WORKSPACE });
	const why: string[] = [];
	for (const person of all.persons.value) {
		const key = callerKey({ kind: "person", person } as PiRoamPrincipal);
		const access = await ctx.get(SessionAccess, { session: sessionOf(conversation), callerKey: key });
		if (access.answer.value?.ticks.includes("send") !== true) continue;
		const there = await things.answerOf({ workspace: project, thing: project, callerKey: key }, ctx);
		// Share is what an Admin alone has.
		if (there?.ticks.includes("share") !== true) why.push((await people.named({ person }, ctx))?.name ?? person);
	}
	return { on, works: why.length === 0, why };
}
