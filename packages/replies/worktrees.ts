// What `tung.worktrees` lets other plugins' server code do, as its `contract.server.ts` declares it: a copy, since a
// plugin's build takes nothing from a folder beside it. `test/thread.test.ts` holds the two to each other.
import { arr, bool, int, lit, method, obj, plugin, SessionId, str, union } from "@earendil-works/pi-roam/v1";

const ofSession = obj({ session: SessionId });
const LandAnswer = union([
	obj({ kind: lit("landed"), commits: int(), pushed: bool(), local: bool() }),
	obj({ kind: lit("conflict"), files: arr(str()) }),
]);

export const WORKTREES = "tung.worktrees";
export const Worktrees = plugin(WORKTREES).local("worktrees", {
	version: 2,
	params: {},
	members: {
		begin: method(ofSession, obj({ made: bool() })),
		land: method(ofSession, union([LandAnswer, obj({ kind: lit("nothing") })])),
		standing: method(ofSession, obj({ dirty: int(), ahead: int() })),
	},
});
