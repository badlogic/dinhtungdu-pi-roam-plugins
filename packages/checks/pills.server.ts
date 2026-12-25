// What a pill over the message box can do of this plugin's, for `tung.replies`: the server's half, which says when it fits.
// The page's is `pill.ts`. With that plugin off nothing reads it.
//
// `SessionAction` is a copy of packages/replies/contract.server.ts, as a plugin's build takes nothing from a folder beside
// it. `test/checks.test.ts` holds the two to each other.
import {
	type Ctx,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	plugin,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { Checks } from "./contract.server.ts";
import { checksPlugin, RUN_PILL } from "./plugin.ts";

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
	contribute(host, checksPlugin.id("pills"), (self) => {
		const checks = self.get(Checks, {});
		self.contribute(SessionActions, [
			{
				id: RUN_PILL,
				says: "Runs the project's checks (tests, types, style) on the files as they are now, and shows how they go. For changes that no run has passed yet.",
				idle: true,
				fits: async (session, ctx) => {
					const { standing } = await checks.standing({ session }, ctx);
					return standing === "unknown" || standing === "stale" || standing === "failed";
				},
			},
		]);
	});
}
