// What a pill over the message box can do of this plugin's, for `tung.replies`: the server's half, which says when it fits.
// The page's is `pill.ts`. With that plugin off nothing reads it.
//
// `SessionAction` is a copy of packages/replies/contract.server.ts, as a plugin's build takes nothing from a folder beside
// it. `test/rules.test.ts` holds the two to each other.
import {
	type Ctx,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	plugin,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { TOUR_PILL, tourPlugin } from "./plugin.ts";

export type SessionAction = {
	readonly id: string;
	readonly says: string;
	readonly ends?: true;
	readonly idle?: true;
	fits(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean>;
};
export const SessionActions = plugin("tung.replies").registry<readonly SessionAction[], readonly SessionAction[]>(
	"session-actions",
	{ version: 1 },
);

export function offerPills(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, tourPlugin.id("pills"), (self) => {
		self.contribute(SessionActions, [
			{
				id: TOUR_PILL,
				says: "Opens a guided tour of the change, a few steps in the order it is easiest to follow. For a change over many files that the user should understand, rather than its plain list of changes.",
				// The page knows how large the change is.
				fits: async () => true,
			},
		]);
	});
}
