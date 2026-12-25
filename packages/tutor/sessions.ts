// The sessions the tutor made: lessons and note keepers. Kept so that other plugins can be told of them: in both what
// comes next is the learner's own to think of, or nobody's, so suggested replies are off there until the learner turns
// them on. Server code of this plugin only: it checks no caller.
//
// A copy of `OffAtFirst` in packages/replies/contract.server.ts, as a plugin's build takes nothing from a folder beside
// it. `test/tutor.test.ts` holds the two to each other. With that plugin off nothing reads it.
import {
	contribute,
	eq,
	type FacetHost,
	method,
	obj,
	type PiRoamPrincipal,
	plugin,
	queries,
	query,
	reportError,
	SessionId,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { TopicId } from "./contract.ts";
import { NoteStore } from "./note-store.ts";
import { tutorPlugin } from "./plugin.ts";
import { Sitting } from "./sitting.ts";

export type OffAtFirst = readonly { readonly session: SessionId; readonly row?: WorkspaceId }[];
export const OffAtFirst = plugin("tung.replies").registry<OffAtFirst, OffAtFirst>("off-at-first", { version: 1 });

/** At most as many sessions are told of, the newest first, and as many topics looked at for those of before. */
const MAX = 1_000;

const MADE = { session: SessionId, topic: TopicId };
const Made = obj(MADE);
const Rows = tutorPlugin.table("sessions", {
	version: 1,
	columns: MADE,
	key: ["session"],
	indexes: { by_topic: ["topic"] },
});

export const TutorSessions = tutorPlugin.local("sessions", {
	version: 1,
	params: {},
	members: {
		made: queries(Made, { all: obj({}), of: obj({ topic: TopicId }) }),
		add: method(Made),
		drop: method(obj({ session: SessionId })),
	},
});

export function serveSessions(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(TutorSessions, (_params, self) => {
		const rows = self.table(Rows);
		return {
			made: self.queries(
				rows,
				{ map: (row) => ({ ...row }) },
				{
					// A session's id begins with when it was made.
					all: (_params: Record<string, never>) => query(Rows).orderBy((row) => row.session, "desc"),
					of: ({ topic }: { topic: TopicId }) => query(Rows).where((row) => eq(row.topic, topic)),
				},
			),
			add: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, row);
					return null;
				}, ctx),
			drop: ({ session }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(rows, { session });
					return null;
				}, ctx),
		};
	});
	contribute(host, tutorPlugin.id("sessions-told"), (self) => {
		const sessions = self.get(TutorSessions, {});
		self.contribute(
			OffAtFirst,
			self.derive([self.liveQuery(sessions.made.all, {}, { first: MAX })], ([{ rows }]) =>
				rows.map(({ session }) => ({ session })),
			),
		);
		self.contribute(SessionRemoved, async (session, ctx) => void (await sessions.drop({ session }, ctx)));
		// Those made before they were kept here: each topic's last lesson and its keeper.
		self.onLive(async (ctx) => {
			const notes = await ctx.get(NoteStore, {});
			for (const { topic } of (await notes.linked.all.page({}, MAX, ctx)).items) {
				if ((await sessions.made.of.page({ topic }, 1, ctx)).items.length > 0) continue;
				try {
					const lesson = await (await ctx.get(Sitting, { topic })).last({}, ctx);
					const keeper = (await notes.keeping.one.page({ topic }, 1, ctx)).items[0]?.session ?? null;
					for (const session of [lesson, keeper])
						if (session !== null) await sessions.add({ session: sessionOf(session), topic }, ctx);
				} catch (error) {
					if (ctx.abortSignal?.aborted) return;
					reportError("tutor: finding a topic's sessions of before", error);
				}
			}
		});
	});
}
