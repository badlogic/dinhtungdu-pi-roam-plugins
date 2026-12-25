// Which list a session does a task of. Server code of this plugin only: it checks no caller.
import {
	eq,
	type FacetHost,
	int,
	method,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { TasksId } from "./contract.ts";
import { projectPlugin } from "./plugin.ts";

const ROW = {
	session: SessionId,
	list: str<TasksId>(),
	/** Where the list lives. */
	workspace: WorkspaceId,
	task: int(),
};
const Row = obj(ROW);
const Rows = projectPlugin.table("work", { version: 1, columns: ROW, key: ["session"] });

export const WorkStore = projectPlugin.local("work-store", {
	version: 1,
	params: {},
	members: {
		rows: queries(Row, { one: obj({ session: SessionId }) }),
		put: method(Row),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(WorkStore, (_params, self) => {
		const rows = self.table(Rows);
		return {
			rows: self.queries(
				rows,
				{ map: (row) => ({ ...row }) },
				{ one: ({ session }: { session: SessionId }) => query(Rows).where((row) => eq(row.session, session)) },
			),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, row);
					return null;
				}, ctx),
		};
	});
}
