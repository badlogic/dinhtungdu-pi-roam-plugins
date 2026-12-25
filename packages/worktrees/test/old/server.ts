// The first version's two tables of each place's choices, as its `store.ts` declared them, and their writes.
import { bool, defineFacet, method, obj, plugin, WorkspaceId } from "@earendil-works/pi-roam/v1";

const old = plugin("tung.worktrees");
const PLACE = { workspace: WorkspaceId, on: bool() };
const WAY = { workspace: WorkspaceId, pulls: bool() };
const Places = old.table("places", { version: 1, columns: PLACE, key: ["workspace"] });
const Ways = old.table("ways", { version: 1, columns: WAY, key: ["workspace"] });

// Pi keeps a table under the name of the object that serves it: this one, as in the first version.
export const OldStore = old.local("store", {
	version: 1,
	params: {},
	members: { putPlace: method(obj(PLACE)), putWay: method(obj(WAY)) },
});

export default defineFacet((host) => {
	host.serve(OldStore, (_params, self) => {
		const places = self.table(Places);
		const ways = self.table(Ways);
		return {
			putPlace: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(places, row);
					return null;
				}, ctx),
			putWay: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(ways, row);
					return null;
				}, ctx),
		};
	});
});
