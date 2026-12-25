// The stored automations, each one value beside the time the clock has to look at it. Every step of `rules.ts` is one
// write here, so what is due is known to be taken before anything of it runs. Server code of this plugin only: it
// checks no caller.
import {
	arr,
	bool,
	type Ctx,
	eq,
	evolveTable,
	type FacetHost,
	int,
	invalid,
	json,
	lte,
	method,
	nullable,
	obj,
	oneOf,
	opt,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { AutomationId, Change, Nothing, Place } from "./contract.ts";
import { inWords, messages } from "./messages.ts";
import { automationsPlugin } from "./plugin.ts";
import * as rules from "./rules.ts";
import { When } from "./when.ts";

const run = {
	id: str(),
	at: int(),
	due: nullable(int()),
	late: bool(),
	session: nullable(WorkspaceId),
	sent: nullable(int()),
};
const stored = {
	prompt: str(),
	when: When,
	zone: str(),
	limit: int(),
	on: bool(),
	due: nullable(int()),
	last: nullable(
		obj({
			at: int(),
			late: bool(),
			session: nullable(WorkspaceId),
			how: oneOf("done", "failed", "stopped"),
			why: str(),
		}),
	),
	day: str(),
	count: int(),
};
export const StoredV1 = obj({ ...stored, running: nullable(obj(run)) });
export type StoredV1 = Static<typeof StoredV1>;
export const StoredV2 = obj({ ...stored, quiet: bool(), running: nullable(obj({ ...run, nothing: bool() })) });
export type StoredV2 = Static<typeof StoredV2>;
const Stored = obj({
	...stored,
	quiet: bool(),
	running: nullable(obj({ ...run, nothing: nullable(Place) })),
	nothings: arr(Nothing),
	failures: arr(str()),
});
export type Stored = Static<typeof Stored>;

const Row = obj({
	thing: AutomationId,
	/** Who made it, when a person did: the sessions it makes are theirs. */
	person: nullable(PersonId),
	now: Stored,
});
export type Row = Static<typeof Row>;

/** Version 1, as it was: exported for the test that opens a store of it. */
export const RowsV1 = automationsPlugin.table("automations", {
	version: 1,
	columns: {
		thing: AutomationId,
		person: opt(PersonId),
		/** When the clock has to look at it (`wakesAt`). */
		wakes: int(),
		now: json(StoredV1, { version: 1 }),
	},
	key: ["thing"],
	indexes: { by_wakes: ["wakes"] },
});
/** Version 2: one can be quiet; those there were speak up as before. */
export const RowsV2 = evolveTable(RowsV1, (t) =>
	t.json("now", json(StoredV2, { version: 2, migrate: (old) => fromV1(old as StoredV1) })),
);
/** Version 3: where its runs with nothing new stand. */
const Rows = evolveTable(RowsV2, (t) =>
	t.json(
		"now",
		json(Stored, {
			version: 3,
			migrate: (old, from) => fromV2(from === 1 ? fromV1(old as StoredV1) : (old as StoredV2)),
		}),
	),
);
const fromV1 = (old: StoredV1): StoredV2 => ({
	...old,
	quiet: false,
	running: old.running === null ? null : { ...old.running, nothing: false },
});

const fromV2 = (old: StoredV2): Stored => ({
	...old,
	running: old.running === null ? null : { ...old.running, nothing: null },
	nothings: [],
	failures: [],
});

const OfRun = { thing: AutomationId, id: str() };

export const Store = automationsPlugin.local("store", {
	version: 3,
	params: {},
	members: {
		rows: queries(Row, { one: obj({ thing: AutomationId }), awake: obj({ at: int() }) }),
		put: method(Row),
		drop: method(obj({ thing: AutomationId })),
		/** Takes the run that is due, or with `byHand` one asked for; its id tells whether it was taken. */
		take: method(obj({ ...OfRun, at: int(), byHand: bool() }), obj({ taken: bool() })),
		begunIn: method(obj({ ...OfRun, session: WorkspaceId })),
		sent: method(obj({ ...OfRun, at: int() })),
		/** Its agent says it brought nothing new; `noted`: it is under way in that session, and quiet. */
		nothingNew: method(obj({ ...OfRun, session: WorkspaceId, place: Place }), obj({ noted: bool() })),
		end: method(obj({ ...OfRun, how: oneOf("done", "failed", "stopped"), why: str() })),
		turn: method(obj({ thing: AutomationId, on: bool(), at: int() })),
		change: method(obj({ thing: AutomationId, change: Change, at: int() })),
	},
});

/** A rule's refusal, said to whoever asked. */
export function byTheRules<T>(work: () => T): T {
	try {
		return work();
	} catch (error) {
		if (!(error instanceof rules.RuleError)) throw error;
		throw invalid("args", `automations: ${inWords(error.key)}`, {
			message: messages.message(error.key),
		});
	}
}

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Store, (_params, self) => {
		const rows = self.table(Rows);
		const change = (thing: AutomationId, step: (now: Stored) => Stored, ctx: Ctx<PiRoamPrincipal>) =>
			self.tx(async (tx) => {
				const row = await tx.get(rows, { thing });
				if (row === undefined) return null;
				const now = byTheRules(() => step(row.now));
				if (now !== row.now) tx.put(rows, { ...row, now, wakes: rules.wakesAt(now) });
				return now;
			}, ctx);
		return {
			rows: self.queries(
				rows,
				{
					reads: ["thing", "person", "now"],
					map: ({ thing, person, now }) => ({ thing, person: person ?? null, now }),
				},
				{
					one: ({ thing }: { thing: AutomationId }) => query(Rows).where((row) => eq(row.thing, thing)),
					awake: ({ at }: { at: number }) =>
						query(Rows)
							.where((row) => lte(row.wakes, at))
							.orderBy((row) => row.wakes, "asc"),
				},
			),
			put: ({ thing, person, now }, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, { thing, ...(person === null ? {} : { person }), wakes: rules.wakesAt(now), now });
					return null;
				}, ctx),
			drop: ({ thing }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(rows, { thing });
					return null;
				}, ctx),
			take: async ({ thing, id, at, byHand }, ctx) => {
				const now = await change(
					thing,
					(one) => (byHand ? rules.takenByHand(one, id, at) : rules.taken(one, id, at)),
					ctx,
				);
				return { taken: now?.running?.id === id };
			},
			begunIn: async ({ thing, id, session }, ctx) => {
				await change(thing, (one) => rules.begunIn(one, id, session), ctx);
				return null;
			},
			sent: async ({ thing, id, at }, ctx) => {
				await change(thing, (one) => rules.sentAt(one, id, at), ctx);
				return null;
			},
			nothingNew: async ({ thing, id, session, place }, ctx) => {
				const now = await change(thing, (one) => rules.broughtNothing(one, id, session, place), ctx);
				return { noted: now?.running?.id === id && now.running.nothing !== null };
			},
			end: async ({ thing, id, how, why }, ctx) => {
				await change(thing, (one) => rules.ended(one, id, how, why), ctx);
				return null;
			},
			turn: async ({ thing, on, at }, ctx) => {
				await change(thing, (one) => rules.turned(one, on, at), ctx);
				return null;
			},
			change: async ({ thing, change: given, at }, ctx) => {
				await change(thing, (one) => rules.changed(one, given, at), ctx);
				return null;
			},
		};
	});
}
