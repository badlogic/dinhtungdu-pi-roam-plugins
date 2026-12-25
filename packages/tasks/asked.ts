// The requests of Pi's own that carry a project's open questions, each with the decision it is for: what is followed until
// it is settled (`settling.ts`). Server code of this plugin only: it checks no caller.
import {
	eq,
	type FacetHost,
	int,
	method,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { TasksId } from "./contract.ts";
import { tasksPlugin } from "./plugin.ts";

const ROW = { request: str(), list: str<TasksId>(), workspace: WorkspaceId, decision: int() };
const Row = obj(ROW);
const Rows = tasksPlugin.table("asked", { version: 1, columns: ROW, key: ["request"] });

export const Asked = tasksPlugin.local("asked-store", {
	version: 1,
	params: {},
	members: {
		rows: queries(Row, { all: obj({}) }),
		put: method(Row),
		settled: method(obj({ request: str() })),
	},
});

export function serveAsked(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Asked, (_params, self) => {
		const rows = self.table(Rows);
		return {
			rows: self.queries(
				rows,
				{ map: (row) => ({ ...row }) },
				{ all: (_none: Record<string, never>) => query(Rows).orderBy((row) => row.request, "asc") },
			),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, row);
					return null;
				}, ctx),
			settled: ({ request }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(rows, (row) => eq(row.request, request));
					return null;
				}, ctx),
		};
	});
}
