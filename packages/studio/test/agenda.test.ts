// What stands where at Home, and which of the last things show.
import assert from "node:assert/strict";
import { it } from "node:test";
import { agenda, type Entry, fewOf, GROUPS, type Made, type Sat } from "../agenda.ts";
import type { Mood } from "../creature.tsx";
import type { HomeRow } from "../home-rows.ts";

const sat = (id: string, mood: Mood, at = 1): Sat => ({ id, name: id, mood, at });
const row = (id: string, when: HomeRow["when"], more: Partial<HomeRow> = {}): HomeRow => ({
	...{ id, name: id, when, at: 1, Icon: () => null, href: `/${id}` },
	...more,
});
const NOBODY = new Map<string, string>();
const home = (
	sessions: readonly Sat[],
	rows: readonly HomeRow[] = [],
	asking: ReadonlyMap<string, string> = NOBODY,
	things: readonly Made[] = [],
) => {
	const groups = agenda({ sessions, asking, things, given: rows.map((each) => ({ source: "a", row: each })) });
	return { groups, names: Object.fromEntries(GROUPS.map((group) => [group, groups[group].map(({ name }) => name)])) };
};

it("puts what waits first, by what a session is at and asks", () => {
	const all = [sat("sleeps", "asleep"), sat("fails", "failed", 2), sat("runs", "working"), sat("asks", "asleep", 3)];
	const { groups, names } = home(all, [], new Map([["asks", "Which day?"]]));
	assert.deepEqual(names, { needs: ["asks", "fails"], now: ["runs"], next: [], last: ["sleeps"] });
	assert.equal(groups.needs[0]?.line, "Which day?");
	assert.equal(groups.needs[1]?.says, "fails", "its last words say why");
});

it("has a project as one row, for its conversation and all its pieces", () => {
	const all = [sat("talk", "asleep", 9), sat("piece", "working"), sat("own", "asleep")];
	const project = row("shop", "last", { session: "talk", holds: ["piece"] });
	const { groups, names } = home(all, [project]);
	assert.deepEqual(names, { needs: [], now: [], next: [], last: ["shop", "own"] });
	assert.equal(groups.last[0]?.at, 9, "as new as what was last said there");
	assert.equal(groups.last[0]?.waits, undefined, "opens as it says itself");
});

it("shows on such a row what its sessions ask, and goes there", () => {
	const project = row("shop", "now", { line: "Cart", session: "talk", holds: ["piece"] });
	const asked = home([sat("talk", "asleep"), sat("piece", "asleep")], [project], new Map([["piece", "May I?"]]));
	assert.deepEqual(asked.names.needs, ["shop"]);
	assert.deepEqual([asked.groups.needs[0]?.line, asked.groups.needs[0]?.waits], ["May I?", "piece"]);
	const answered = home([sat("talk", "wants")], [project]);
	assert.deepEqual([answered.groups.needs[0]?.waits, answered.groups.needs[0]?.says], ["talk", "talk"]);
	// What it needs itself it says best.
	const needs = row("shop", "needs", { line: "Two questions", session: "talk" });
	const own = home([sat("talk", "asleep")], [needs], new Map([["talk", "One?"]]));
	assert.deepEqual([own.groups.needs[0]?.line, own.groups.needs[0]?.waits], ["Two questions", undefined]);
});

it("keeps what comes next in its order, and leaves out what nobody ever touched", () => {
	const { names } = home(
		[],
		[row("evening", "next", { at: 9 }), row("noon", "next", { at: 5 }), row("new", "last", { at: 0 })],
	);
	assert.deepEqual(names, { needs: [], now: [], next: ["noon", "evening"], last: [] });
});

it("leaves room for other kinds among the last things, and fills up with one where there is no other", () => {
	const of = (kind: string, count: number) =>
		Array.from({ length: count }, (_, at) => ({ key: `${kind}${at}`, kind }) as Entry);
	const keys = (entries: readonly Entry[]) => entries.map(({ key }) => key);
	const all = [...of("session", 6), ...of("board", 1), ...of("topic", 2)];
	assert.deepEqual(keys(fewOf(all, 5, 3)), ["session0", "session1", "session2", "board0", "topic0"]);
	assert.equal(fewOf(of("session", 9), 5, 3).length, 5);
	assert.equal(fewOf(of("session", 2), 5, 3).length, 2);
});
