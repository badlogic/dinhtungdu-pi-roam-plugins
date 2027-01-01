// The beans, recipes and brews of this Pi. Server code of this plugin only: it checks no caller. Each row keeps its
// record as JSON, so a field added later needs no migration: a record read back is filled with the defaults first.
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
} from "@earendil-works/pi-roam/v1";
import type { Bean, Brew, Recipe } from "./contract.ts";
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
