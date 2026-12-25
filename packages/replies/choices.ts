// Who has turned the replies off in which session, kept on the server: the same on all of a person's devices, there after
// a restart, and known without starting the session's worker. A row says off; on, as everywhere at first, has none.
import {
	type Ctx,
	contribute,
	eq,
	type FacetHost,
	int,
	method,
	obj,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	until,
} from "@earendil-works/pi-roam/v1";
import { callerKey, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionHere } from "@earendil-works/pi-roam/v1/sessions";
import { repliesPlugin } from "./plugin.ts";

/** At most as many of a person's sessions, the last turned off first, and of a session's people. */
export const OFF_MAX = 1_000;

const OFF = { person: PersonId, session: SessionId, at: int() };
const Off = obj(OFF);

const Offs = repliesPlugin.table("offs", {
	version: 1,
	columns: OFF,
	key: ["person", "session"],
	indexes: { by_session: ["session"], by_person: ["person", "at"] },
});

/** The rows and their writes. Server code of this plugin only: it checks no caller. */
export const Choices = repliesPlugin.local("choices", {
	version: 1,
	params: {},
	members: {
		rows: queries(Off, { of: obj({ person: PersonId }), here: obj({ session: SessionId }) }),
		off: method(obj({ person: PersonId, session: SessionId })),
		on: method(obj({ person: PersonId, session: SessionId })),
	},
});

export function serveChoices(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Choices, (_params, self) => {
		const offs = self.table(Offs);
		return {
			rows: self.queries(
				offs,
				{ map: (row) => ({ ...row }) },
				{
					of: ({ person }: { person: PersonId }) =>
						query(Offs)
							.where((row) => eq(row.person, person))
							.orderBy((row) => row.at, "desc"),
					here: ({ session }: { session: SessionId }) => query(Offs).where((row) => eq(row.session, session)),
				},
			),
			off: (key, ctx) =>
				self.tx(async (tx) => {
					tx.put(offs, { ...key, at: Date.now() });
					return null;
				}, ctx),
			on: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(offs, key);
					return null;
				}, ctx),
		};
	});
	contribute(host, repliesPlugin.id("forgetting"), (self) => {
		const choices = self.get(Choices, {});
		self.contribute(SessionRemoved, async (session, ctx) => {
			const { items } = await choices.rows.here.page({ session }, OFF_MAX, ctx);
			for (const { person } of items) await choices.on({ person, session }, ctx);
		});
	});
}

/**
 * Whether anyone in `session` wants replies, asked as the server. With nobody's turned off, yes. Else only someone who is
 * there counts, having said something (`said`) or having it open, and may write: who may come one day costs no request.
 */
export async function isWanted(
	session: SessionId,
	said: readonly PersonId[],
	ctx: Ctx<PiRoamPrincipal>,
): Promise<boolean> {
	const { items } = await (await ctx.get(Choices, {})).rows.here.page({ session }, OFF_MAX, ctx);
	if (items.length === 0) return true;
	const here = await until((await ctx.get(SessionHere, { session })).list, () => true, ctx);
	const off = new Set(items.map(({ person }) => person));
	for (const person of new Set([...said, ...here.rows.map((row) => row.person)]))
		if (!off.has(person) && (await maySend(session, person, ctx))) return true;
	return false;
}

/** Whether `person` may write in `session`: no one else is shown any. */
async function maySend(session: SessionId, person: PersonId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const key = callerKey({ kind: "person", person, name: "" });
	const access = await ctx.get(SessionAccess, { session, callerKey: key });
	return (await until(access.answer, () => true, ctx))?.ticks.includes("send") === true;
}
