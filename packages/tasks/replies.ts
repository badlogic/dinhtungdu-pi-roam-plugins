// What this plugin tells `tung.replies` of sessions, for whoever suggests a person's next words: that a project's
// conversation is never finished and has the replies off at first, and that another does one piece. With that plugin off
// nothing reads it.
//
// A copy of `SessionLines`, `ArchiveHolds` and `OffAtFirst` in packages/replies/contract.server.ts, as a plugin's build takes nothing
// from a folder beside it. `test/copies.test.ts` holds the two to each other.
import {
	type Ctx,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	plugin,
	type SessionId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { tasksPlugin } from "./plugin.ts";
import { CONVERSATION, WorkStore } from "./store.ts";

const replies = plugin("tung.replies");
export type SessionLines = { lines(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<readonly string[]> };
export const SessionLines = replies.registry<SessionLines, readonly SessionLines[]>("session-lines", { version: 1 });
export type ArchiveHolds = { holds(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> };
export const ArchiveHolds = replies.registry<ArchiveHolds, readonly ArchiveHolds[]>("archive-holds", { version: 1 });
export type OffAtFirst = readonly { readonly session: SessionId; readonly row?: WorkspaceId }[];
export const OffAtFirst = replies.registry<OffAtFirst, OffAtFirst>("off-at-first", { version: 1 });

/** At most as many conversations, more than anyone has projects. */
const MAX = 1_000;
const LASTING =
	"It is its project's one lasting conversation, from which the project's other sessions are run. It is never finished: never suggest to archive or end it.";
const PIECE = "It does one piece of its project's work, and is finished when that piece is.";

export function tellReplies(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, tasksPlugin.id("replies"), (self) => {
		const store = self.get(WorkStore, {});
		self.contribute(SessionLines, {
			lines: async (session, ctx) => {
				const [row] = (await store.rows.one.page({ session }, 1, ctx)).items;
				return row === undefined ? [] : [row.task === CONVERSATION ? LASTING : PIECE];
			},
		});
		self.contribute(ArchiveHolds, {
			holds: async (session, ctx) =>
				(await store.rows.one.page({ session }, 1, ctx)).items[0]?.task === CONVERSATION,
		});
		self.contribute(
			OffAtFirst,
			// The sidebar has no row for a conversation but its project's.
			self.derive([self.liveQuery(store.rows.conversations, {}, { first: MAX })], ([{ rows }]) =>
				rows.map(({ session, workspace }) => ({ session, row: workspace })),
			),
		);
	});
}
