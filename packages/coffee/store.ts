// The beans, recipes and brews of this Pi. Server code of this plugin only: it checks no caller. Each row keeps its
// record as JSON, so a field added later needs no migration: a record read back is filled with the defaults first.
import {
	type Ctx,
	eq,
	type FacetHost,
	int,
	method,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	str,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import type { Bean, Brew, LitaNow, Recipe } from "./contract.ts";
import { coffeePlugin } from "./plugin.ts";

const COLUMNS = { part: str(), id: str(), at: int(), data: str() };
export const Row = obj(COLUMNS);
export type Row = { part: string; id: string; at: number; data: string };
const Rows = coffeePlugin.table("rows", { version: 1, columns: COLUMNS, key: ["part", "id"] });

export const Store = coffeePlugin.local("store", {
	version: 1,
	params: {},
	members: {
		rows: queries(Row, { of: obj({ part: str() }), one: obj({ part: str(), id: str() }) }),
		put: method(Row),
		drop: method(obj({ part: str(), id: str() })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Store, (_params, self) => {
		const rows = self.table(Rows);
		return {
			rows: self.queries(
				rows,
				{ map: (row) => ({ ...row }) },
				{
					of: ({ part }: { part: string }) =>
						query(Rows)
							.where((row) => eq(row.part, part))
							.orderBy((row) => row.at, "desc"),
					one: ({ part, id }: { part: string; id: string }) =>
						query(Rows)
							.where((row) => eq(row.part, part))
							.where((row) => eq(row.id, id)),
				},
			),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, row);
					return null;
				}, ctx),
			drop: ({ part, id }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(rows, { part, id });
					return null;
				}, ctx),
		};
	});
}

export const NEW_BEAN: Omit<Bean, "id" | "at"> = {
	name: "",
	roaster: "",
	origin: "",
	process: "",
	variety: "",
	roast: "",
	roasted: "",
	notes: "",
	weight: 0,
	price: "",
	comment: "",
	finished: false,
	photo: "",
	reading: false,
};
export const NEW_RECIPE: Omit<Recipe, "id" | "at"> = {
	method: "espresso",
	name: "",
	dose: 0,
	out: 0,
	time: 0,
	temp: 0,
	grind: "",
	profile: "",
	steps: "",
	note: "",
	machine: "",
};
export const NEW_BREW: Omit<Brew, "id" | "at"> = {
	method: "espresso",
	bean: "",
	recipe: "",
	dose: 0,
	out: 0,
	time: 0,
	temp: 0,
	grind: "",
	profile: "",
	steps: "",
	taste: "",
	x: 0,
	y: 0,
	tasted: false,
	flavors: "",
	volume: 0,
	trace: "",
	source: "",
	rating: 0,
	note: "",
};

/** A row's record, its fields as the defaults have them where it lacks one (or has one of another type). */
export function recordOf<T extends object>(row: Row, defaults: T): T & { id: string; at: number } {
	let data: Record<string, unknown> = {};
	try {
		data = JSON.parse(row.data) as Record<string, unknown>;
	} catch {}
	const record: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
	for (const [name, value] of Object.entries(defaults))
		if (typeof data[name] === typeof value) record[name] = data[name];
	return { ...(record as T), id: row.id, at: row.at };
}

export const NEW_LITA: LitaNow = {
	seen: 0,
	brewTemp: 0,
	steamTemp: 0,
	active: false,
	started: 0,
	points: [],
	last: "",
	result: "",
	resultOk: false,
	resultAt: 0,
	scale: "",
	weight: -1,
	scaleAt: 0,
};

export const DEFAULTS = { bean: NEW_BEAN, recipe: NEW_RECIPE, brew: NEW_BREW, lita: NEW_LITA };
export type Part = keyof typeof DEFAULTS;

/** What of the store the server's code uses, held by a remote, a route or a timer. */
export type Held = {
	put(row: Row, ctx: Ctx): Promise<unknown>;
	drop(args: { part: string; id: string }, ctx: Ctx): Promise<unknown>;
	rows: {
		one: { page(args: { part: string; id: string }, n: number, ctx: Ctx): Promise<{ items: readonly Row[] }> };
		of: { page(args: { part: string }, n: number, ctx: Ctx): Promise<{ items: readonly Row[] }> };
	};
};

export async function oneOf<P extends Part>(store: Held, part: P, id: string, ctx: Ctx) {
	const row = (await store.rows.one.page({ part, id }, 1, ctx)).items[0];
	return row === undefined ? undefined : recordOf(row, DEFAULTS[part]);
}

/** Every record of `part`, newest first. */
export async function allOf<P extends Part>(store: Held, part: P, ctx: Ctx) {
	return (await store.rows.of.page({ part }, 2000, ctx)).items.map((row) => recordOf(row, DEFAULTS[part]));
}

/** Saves `change` over the record `id` names (a new one without it), and answers its id. */
export async function saved(store: Held, part: Part, change: Record<string, unknown>, ctx: Ctx): Promise<string> {
	const { id: given, at: when, ...fields } = change as { id?: string; at?: number };
	const before = given === undefined ? undefined : await oneOf(store, part, given, ctx);
	const id = before?.id ?? given ?? uuidv7();
	const at = typeof when === "number" ? when : (before?.at ?? Date.now());
	const { id: _id, at: _at, ...kept } = before ?? { ...DEFAULTS[part], id, at };
	const data = { ...kept, ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) };
	await store.put({ part, id, at, data: JSON.stringify(data) }, ctx);
	return id;
}
