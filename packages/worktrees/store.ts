// Which session has which worktree, where new sessions start in one, and which repositories have a spare. Server code of
// this plugin only: it checks no caller.
import {
	bool,
	eq,
	type FacetHost,
	type FolderPath,
	int,
	method,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { worktreesPlugin } from "./plugin.ts";

const TREE = {
	session: SessionId,
	machine: str<MachineId>(),
	/** The repository's main folder. */
	root: str(),
	/** The worktree's folder, `""` when none could be made. */
	path: str(),
	name: str(),
	branch: str(),
	base: str(),
	/** Where the session worked before: it goes back there. */
	home: str<FolderPath>(),
	problem: str(),
};
export const Tree = obj(TREE);
export type Tree = Static<typeof Tree>;

const SPARE = {
	machine: str<MachineId>(),
	root: str(),
	/** A place the machine is reached through. */
	workspace: WorkspaceId,
	/** When a worktree of it was last made or got ready (epoch ms). */
	usedAt: int(),
};
export const Spare = obj(SPARE);
export type Spare = Static<typeof Spare>;

const PLACE = { workspace: WorkspaceId, on: bool() };
const Place = obj(PLACE);

const Trees = worktreesPlugin.table("trees", { version: 1, columns: TREE, key: ["session"] });
const Spares = worktreesPlugin.table("spares", { version: 1, columns: SPARE, key: ["machine", "root"] });
const Places = worktreesPlugin.table("places", { version: 1, columns: PLACE, key: ["workspace"] });

export const TreeStore = worktreesPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		trees: queries(Tree, { one: obj({ session: SessionId }), all: obj({}) }),
		spares: queries(Spare, { all: obj({}) }),
		places: queries(Place, { one: obj({ workspace: WorkspaceId }) }),
		put: method(Tree),
		drop: method(obj({ session: SessionId })),
		putSpare: method(Spare),
		dropSpare: method(obj({ machine: str<MachineId>(), root: str() })),
		putPlace: method(Place),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(TreeStore, (_params, self) => {
		const trees = self.table(Trees);
		const spares = self.table(Spares);
		const places = self.table(Places);
		return {
			trees: self.queries(
				trees,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ session }: { session: SessionId }) => query(Trees).where((row) => eq(row.session, session)),
					all: (_params: Record<string, never>) => query(Trees).orderBy((row) => row.session, "asc"),
				},
			),
			spares: self.queries(
				spares,
				{ map: (row) => ({ ...row }) },
				{ all: (_params: Record<string, never>) => query(Spares).orderBy((row) => row.root, "asc") },
			),
			places: self.queries(
				places,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ workspace }: { workspace: WorkspaceId }) =>
						query(Places).where((row) => eq(row.workspace, workspace)),
				},
			),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(trees, row);
					return null;
				}, ctx),
			drop: ({ session }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(trees, { session });
					return null;
				}, ctx),
			putSpare: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(spares, row);
					return null;
				}, ctx),
			dropSpare: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(spares, key);
					return null;
				}, ctx),
			putPlace: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(places, row);
					return null;
				}, ctx),
		};
	});
}
