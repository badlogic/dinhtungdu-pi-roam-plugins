// What `tung.tasks` lets other plugins' server code read, as its `store.ts` declares it: which sessions are projects'
// conversations. A copy, since a plugin's build takes nothing from a folder beside it. `test/projects.test.ts` holds the
// two to each other.
import { int, method, obj, plugin, queries, SessionId, str, WorkspaceId } from "@earendil-works/pi-roam/v1";

export const TASKS = "tung.tasks";
const Row = obj({ session: SessionId, list: str(), workspace: WorkspaceId, task: int() });

export const WorkStore = plugin(TASKS).local("work-store", {
	version: 1,
	params: {},
	members: {
		rows: queries(Row, { one: obj({ session: SessionId }), conversations: obj({}) }),
		put: method(Row),
	},
});
