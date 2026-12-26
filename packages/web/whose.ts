// Whether nobody but an owner of this Pi writes in a session. Antigravity's sign-in is one person's and may not be shared,
// so its search answers only there. Carried over from packages/claude-agent/whose.ts; a test holds the two together.
import {
	type Ctx,
	type PersonId,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { callerKey, OwnerAccess, RolePersons, SessionAccess } from "@earendil-works/pi-roam/v1/server";

const keyOf = (person: PersonId) => callerKey({ kind: "person", person, name: "" });

export async function isOwner(person: PersonId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	return (await ctx.get(OwnerAccess, { callerKey: keyOf(person) })).owner.value;
}

/** Whether only owners write in `session`. Asked as the server. */
export async function ownersAlone(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const { persons } = await ctx.get(RolePersons, { workspace: PI_WORKSPACE });
	const others = await Promise.all(
		persons.value.map(async (person) => {
			if (await isOwner(person, ctx)) return false;
			const access = await ctx.get(SessionAccess, { session, callerKey: keyOf(person) });
			return access.answer.value?.ticks.includes("send") === true;
		}),
	);
	return !others.includes(true);
}
