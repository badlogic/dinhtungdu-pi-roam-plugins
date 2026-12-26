// What Home hears of a project: how it stands in one look, by the contract Studio declares.
import assert from "node:assert/strict";
import { it } from "node:test";
import {
	type HomeRow as TheirRow,
	type HomeSource as TheirSource,
	homeRows as theirs,
} from "../../studio/home-rows.ts";
import { type HomeRow, type HomeSource, homeRows } from "../at-home.ts";
import type { Decision, Task, TaskState } from "../shapes.ts";
import { standsAt } from "../stands.ts";

const task = (title: string, state: TaskState, at: number) => ({ title, state, at }) as Task;
const asked = (question: string, at: number, state: Decision["state"] = "open") =>
	({ question, at, state }) as Decision;

it("tells Studio's Home by the contract it declares", () => {
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const source: TheirSource = () => null;
	const _back: HomeSource = source;
	const rows: readonly TheirRow[] = [] as readonly HomeRow[];
	const _same: readonly HomeRow[] = rows;
	const read = ({ token, component }: ReturnType<typeof theirs>) => [token.name, component];
	assert.deepEqual(read(homeRows("a", source)), read(theirs("a", source)));
});

it("says the question first, then the pieces that wait, then those at work", () => {
	const works = [task("Cart", "working", 5), task("Search", "working", 6)];
	const waits = [task("Login", "review", 2), task("Tax", "needs", 3), task("Mail", "waiting", 9)];
	assert.deepEqual(standsAt([...works, ...waits], [asked("With tax?", 4), asked("Old?", 8, "answered")]), {
		...{ when: "needs", what: "question", count: 1, words: "With tax?", at: 4 },
	});
	assert.deepEqual(standsAt([...works, ...waits], []), {
		...{ when: "needs", what: "piece", count: 2, words: "Tax", at: 3 },
	});
	assert.deepEqual(standsAt(works, []), { when: "now", what: "work", count: 2, words: "Search", at: 6 });
	assert.deepEqual(standsAt([task("Cart", "done", 7)], []), { when: "last", what: "", count: 0, words: "", at: 7 });
	assert.equal(standsAt([], []).at, 0);
});
