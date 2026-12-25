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
import { tasksPlugin } from "./plugin.ts";

/** The number a conversation has here, in place of a piece's. */
export const CONVERSATION = 0;

const ROW = {
	session: SessionId,
	list: str<TasksId>(),
	/** Where the list lives. */
	workspace: WorkspaceId,
	task: int(),
};
const Row = obj(ROW);
const Rows = tasksPlugin.table("work", { version: 1, columns: ROW, key: ["session"] });

export const WorkStore = tasksPlugin.local("work-store", {
	version: 1,
	params: {},
	members: {
		rows: queries(Row, {
			one: obj({ session: SessionId }),
			/** The projects' conversations. */
			conversations: obj({}),
		}),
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
				{
					one: ({ session }: { session: SessionId }) => query(Rows).where((row) => eq(row.session, session)),
					conversations: (_params: Record<string, never>) =>
						query(Rows)
							.where((row) => eq(row.task, CONVERSATION))
							.orderBy((row) => row.session, "asc"),
				},
			),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, row);
					return null;
				}, ctx),
		};
	});
}
