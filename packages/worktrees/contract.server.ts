// What other plugins' server code does with a session's worktree. It checks no caller: whose session it is and who asks
// are the calling plugin's to know.
import { bool, int, lit, method, obj, SessionId, union } from "@earendil-works/pi-roam/v1";
import { LandAnswer } from "./contract.ts";
import { worktreesPlugin } from "./plugin.ts";

const ofSession = obj({ session: SessionId });

export const Worktrees = worktreesPlugin.local("worktrees", {
	version: 2,
	params: {},
	members: {
		/** Moves the session into a worktree of its own; `made: false` when its folder is in no repository. */
		begin: method(ofSession, obj({ made: bool() })),
		/**
		 * Puts the session's commits on the branch they came from, also while its agent works: for the agent's own call.
		 * Refused while something isn't committed; `nothing` without a worktree or a commit.
		 */
		land: method(ofSession, union([LandAnswer, obj({ kind: lit("nothing") })])),
		/** What is in the session's worktree that the branch it came from doesn't have; nothing without a worktree. */
		standing: method(ofSession, obj({ dirty: int(), ahead: int() })),
	},
});
