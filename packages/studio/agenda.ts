// What stands where at Home: the sessions, the documents and boards, and what other plugins have (`home-rows.ts`), as one
// list in four groups. Values in, values out.
import type { Mood } from "./creature.tsx";
import type { HomeRow } from "./home-rows.ts";

export type Group = HomeRow["when"];
export const GROUPS: readonly Group[] = ["needs", "now", "next", "last"];

/** A session, as Home knows it. */
export type Sat = { readonly id: string; readonly name: string; readonly mood: Mood; readonly at: number };
/** A document, a board: `kind` says which. */
export type Made = { readonly id: string; readonly kind: string; readonly name: string; readonly at: number };
/** Another plugin's row, and whose it is. */
export type Given = { readonly source: string; readonly row: HomeRow };

export type Entry = {
	readonly key: string;
	/** What it is one of: a session, a kind of thing, a source's. */
	readonly kind: string;
	readonly group: Group;
	readonly at: number;
	readonly name: string;
	readonly line: string | undefined;
	/** The session that waits on the person, where the entry's own way doesn't lead to it: a press goes there. */
	readonly waits: string | undefined;
	/** The session to say what it is at, where nothing else does. */
	readonly says: string | undefined;
	readonly of:
		| { readonly is: "session"; readonly session: Sat }
		| { readonly is: "thing"; readonly thing: Made }
		| { readonly is: "given"; readonly row: HomeRow };
};

export const SESSION = "session";
const GROUP_OF: Readonly<Record<Mood, Group>> = { wants: "needs", failed: "needs", working: "now", asleep: "last" };

/** `asking`: what sessions ask the person, by their ids. */
export function agenda({
	sessions,
	asking,
	things,
	given,
}: {
	readonly sessions: readonly Sat[];
	readonly asking: ReadonlyMap<string, string>;
	readonly things: readonly Made[];
	readonly given: readonly Given[];
}): Readonly<Record<Group, readonly Entry[]>> {
	const known = new Map(sessions.map((session) => [session.id, session]));
	const stoodFor = new Set(
		given.flatMap(({ row }) => [...(row.session === undefined ? [] : [row.session]), ...(row.holds ?? [])]),
	);
	const entries: Entry[] = [
		...given.map(({ source, row }) => ofGiven(source, row, known, asking)),
		...sessions.flatMap((session) => (stoodFor.has(session.id) ? [] : [ofSession(session, asking)])),
		...things.map(
			(thing): Entry => ({
				key: thing.id,
				kind: thing.kind,
				group: "last",
				at: thing.at,
				name: thing.name,
				line: undefined,
				waits: undefined,
				says: undefined,
				of: { is: "thing", thing },
			}),
		),
	];
	// One nobody ever touched is nothing to go on with.
	const of = (group: Group) =>
		entries.filter((entry) => entry.group === group && entry.at > 0).sort((a, b) => b.at - a.at);
	return { needs: of("needs"), now: of("now"), next: of("next").reverse(), last: of("last") };
}

function ofSession(session: Sat, asking: ReadonlyMap<string, string>): Entry {
	const question = asking.get(session.id);
	const group = question === undefined ? GROUP_OF[session.mood] : "needs";
	return {
		key: session.id,
		kind: SESSION,
		group,
		at: session.at,
		name: session.name,
		line: question,
		waits: question === undefined ? undefined : session.id,
		says: question === undefined && group !== "last" ? session.id : undefined,
		of: { is: "session", session },
	};
}

function ofGiven(
	source: string,
	row: HomeRow,
	known: ReadonlyMap<string, Sat>,
	asking: ReadonlyMap<string, string>,
): Entry {
	const own = row.session === undefined ? undefined : known.get(row.session);
	const entry = { key: `${source}/${row.id}`, kind: source, name: row.name, of: { is: "given", row } } as const;
	const at = Math.max(row.at, own?.at ?? 0);
	// What it needs itself it says best, and what comes later is no session's news. Else what waits in a session of its counts
	// for more than what it says.
	if (row.when === "needs" || row.when === "next")
		return {
			...entry,
			group: row.when,
			at: row.when === "next" ? row.at : at,
			line: row.line,
			waits: undefined,
			says: undefined,
		};
	const asks = [row.session, ...(row.holds ?? [])].find((session) => session !== undefined && asking.has(session));
	if (asks !== undefined)
		return { ...entry, group: "needs", at, line: asking.get(asks), waits: asks, says: undefined };
	const its = own === undefined ? "last" : GROUP_OF[own.mood];
	if (its === "needs") return { ...entry, group: "needs", at, line: undefined, waits: own?.id, says: own?.id };
	const works = row.when === "now" || its === "now";
	return {
		...entry,
		group: works ? "now" : "last",
		at,
		line: row.line,
		waits: undefined,
		says: works && row.line === undefined ? own?.id : undefined,
	};
}

/**
 * The first `few` of `entries`, with at most `same` of one kind while there are others, so that a day of sessions leaves
 * room for the document of this morning. In their order.
 */
export function fewOf(entries: readonly Entry[], few: number, same: number): readonly Entry[] {
	const count = new Map<string, number>();
	const mixed = entries.filter(({ kind }) => {
		const now = (count.get(kind) ?? 0) + 1;
		count.set(kind, now);
		return now <= same;
	});
	const kept = new Set(mixed.slice(0, few));
	for (const entry of entries) if (kept.size < few) kept.add(entry);
	return entries.filter((entry) => kept.has(entry));
}
