// What this plugin tells `tung.replies` of a session, for whoever suggests a person's next words: whether ending it would
// leave work behind, which also keeps it out of the Archive there. With that plugin off nothing reads it.
//
// A copy of `SessionLines` and `ArchiveHolds` in packages/replies/contract.server.ts, as a plugin's build takes nothing from a folder beside
// it. `test/replies.test.ts` holds the two to each other.
import {
	type Ctx,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	plugin,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { Worktrees } from "./contract.server.ts";
import { worktreesPlugin } from "./plugin.ts";

const replies = plugin("tung.replies");
export type SessionLines = { lines(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<readonly string[]> };
export const SessionLines = replies.registry<SessionLines, readonly SessionLines[]>("session-lines", { version: 1 });
export type ArchiveHolds = { holds(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> };
export const ArchiveHolds = replies.registry<ArchiveHolds, readonly ArchiveHolds[]>("archive-holds", { version: 1 });

/** What is left in a session's copy, as a sentence. */
export const leftBehind = ({ dirty, ahead }: { readonly dirty: number; readonly ahead: number }): string =>
	dirty === 0 && ahead === 0
		? "Nothing of its work is left uncommitted or off the main branch in a copy of its own."
		: `In its own copy ${dirty} changed files are not committed and ${ahead} commits are not on the main branch: ending the session now would leave them behind.`;

export function tellReplies(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, worktreesPlugin.id("replies"), (self) => {
		const worktrees = self.get(Worktrees, {});
		self.contribute(SessionLines, {
			lines: async (session, ctx) => [leftBehind(await worktrees.standing({ session }, ctx))],
		});
		self.contribute(ArchiveHolds, {
			holds: async (session, ctx) => {
				const { dirty, ahead } = await worktrees.standing({ session }, ctx);
				return dirty > 0 || ahead > 0;
			},
		});
	});
}
