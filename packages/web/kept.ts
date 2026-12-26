// The pages agents opened, so they can read on without fetching them again: each for the session that opened it, for a
// week, and gone with the session. Server code of this plugin only: it checks no caller.
import {
	contribute,
	eq,
	type FacetHost,
	int,
	lt,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	query,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { webPlugin } from "./plugin.ts";

const WEEK = 7 * 24 * 60 * 60_000;
/** A session's last ones; one more takes the oldest's place. */
export const PAGES_MAX = 40;

const MARK = { session: SessionId, id: str(), at: int(), url: str(), title: str() };
const WORDS = { session: SessionId, id: str(), at: int(), text: str() };
export const KeptPage = obj({ ...MARK, text: str() });
export type KeptPage = Static<typeof KeptPage>;

const Marks = webPlugin.table("pages", {
	version: 1,
	columns: MARK,
	key: ["session", "id"],
	indexes: { by_time: ["session", "at", "id"] },
});
/** Apart from the rest, as a page can be long and is seldom looked at again. */
const Words = webPlugin.table("words", { version: 1, columns: WORDS, key: ["session", "id"] });

export const Kept = webPlugin.local("kept", {
	version: 1,
	params: {},
	members: {
		put: method(KeptPage),
		one: method(obj({ session: SessionId, id: str() }), union([KeptPage, nul()])),
		drop: method(obj({ session: SessionId })),
	},
});

export function serveKept(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Kept, (_params, self) => {
		const marks = self.table(Marks);
		const words = self.table(Words);
		return {
			put: ({ text, ...mark }, ctx) =>
				self.tx(async (tx) => {
					const { session, id, at } = mark;
					const last = query(Marks)
						.where((row) => eq(row.session, session))
						.orderBy((row) => row.at, "desc");
					const { items } = await tx.page(marks, last, PAGES_MAX + 10);
					for (const old of items.slice(PAGES_MAX - 1)) {
						tx.delete(marks, { session, id: old.id });
						tx.delete(words, { session, id: old.id });
					}
					// Whoever's: a page a week old goes with the next one that is opened.
					tx.deleteWhere(marks, (row) => lt(row.at, at - WEEK));
					tx.deleteWhere(words, (row) => lt(row.at, at - WEEK));
					tx.put(marks, mark);
					tx.put(words, { session, id, at, text });
					return null;
				}, ctx),
			one: (key, ctx) =>
				self.tx(async (tx) => {
					const mark = await tx.get(marks, key);
					const said = await tx.get(words, key);
					if (mark === undefined || said === undefined || mark.at < Date.now() - WEEK) return null;
					return { ...mark, text: said.text };
				}, ctx),
			drop: ({ session }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(marks, (row) => eq(row.session, session));
					tx.deleteWhere(words, (row) => eq(row.session, session));
					return null;
				}, ctx),
		};
	});
	contribute(host, webPlugin.id("forgetting"), (self) => {
		const kept = self.get(Kept, {});
		self.contribute(SessionRemoved, async (session, ctx) => void (await kept.drop({ session }, ctx)));
	});
}
