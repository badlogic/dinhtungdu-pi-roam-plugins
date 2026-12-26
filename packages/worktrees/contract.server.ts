// What other plugins' server code may ask of a session's worktree. It checks no caller: whose session it is and who asks
// are the calling plugin's to know.
import { int, method, obj, SessionId } from "@earendil-works/pi-roam/v1";
import { worktreesPlugin } from "./plugin.ts";

export const Worktrees = worktreesPlugin.local("worktrees", {
	version: 3,
	params: {},
	members: {
		/** What is in the session's worktree that the branch it came from doesn't have; nothing without a worktree. */
		standing: method(obj({ session: SessionId }), obj({ dirty: int(), ahead: int() })),
	},
});
