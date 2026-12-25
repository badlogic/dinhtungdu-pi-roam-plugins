// Brings words to a session's agent, whatever it is at: into the run under way, behind it, or in its place.
import { type Ctx, type PiRoamPrincipal, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import type { Told, When } from "./contract.ts";

export async function delivered(
	session: WorkspaceId,
	when: When,
	send: (whenBusy: "steer" | "followUp") => Promise<unknown>,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Told> {
	const control = await ctx.get(SessionControl, { session: sessionOf(session) });
	const busy = (await control.answer({ entries: 1 }, ctx)).state === "working";
	if (busy && when === "instead") await control.stop({}, ctx);
	await send(when === "after" ? "followUp" : "steer");
	if (!busy) return { how: "began", says: "It was at nothing and begins on this now." };
	switch (when) {
		case "now":
			return {
				how: "now",
				says: "It is at work and reads this at its next step, once the command it runs has ended.",
			};
		case "after":
			return { how: "after", says: "It reads this once what it is at is done." };
		case "instead":
			return { how: "instead", says: "What it was at is stopped, and it goes on with this." };
	}
}
