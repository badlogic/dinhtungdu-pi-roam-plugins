import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Settings, Task } from "../contract.ts";
import { added, changed, isAtRest, moved, RuleError, startable, without } from "../rules.ts";

const GO: Settings = { running: true, atOnce: 2, lands: true };
const list = (...after: number[][]): Task[] =>
	added(
		[],
		after.map((one, at) => ({ title: `T${at + 1}`, brief: "b", after: one })),
		0,
	).tasks;
const ids = (tasks: readonly Task[]) => tasks.map(({ id }) => id);

describe("what may be begun", () => {
	it("begins the first ones there is room for, in the list's order", () => {
		const tasks = list([], [], []);
		assert.deepEqual(ids(startable(tasks, GO)), [1, 2]);
		assert.deepEqual(ids(startable(moved(tasks, 1, "working", "", 1), GO)), [2]);
		assert.deepEqual(ids(startable(tasks, { ...GO, running: false })), []);
	});

	it("keeps one waiting until everything before it is done, not only looked at", () => {
		let tasks = list([], [], [1, 2]);
		for (const state of ["working", "needs", "review"] as const) {
			tasks = moved(moved(tasks, 1, "done", "", 1), 2, state, "", 1);
			assert.deepEqual(ids(startable(tasks, GO)), []);
		}
		assert.deepEqual(ids(startable(moved(tasks, 2, "done", "", 1), GO)), [3]);
	});

	it("gives a task that needs someone no place among the ones worked on", () => {
		const tasks = moved(moved(list([], [], []), 1, "needs", "?", 1), 2, "working", "", 1);
		assert.deepEqual(ids(startable(tasks, GO)), [3]);
	});

	it("is at rest once nothing works and nothing can begin", () => {
		const tasks = list([], [1]);
		assert.equal(isAtRest(tasks, GO), false);
		assert.equal(isAtRest(moved(tasks, 1, "working", "", 1), GO), false);
		assert.equal(isAtRest(moved(tasks, 1, "needs", "?", 1), GO), true);
	});
});

describe("the list", () => {
	it("counts on from the highest number, also after one was taken off", () => {
		const tasks = without(list([], [], [2]), 1);
		assert.deepEqual(added(tasks, [{ title: "N", brief: "b", after: [3] }], 0).ids, [4]);
	});

	it("refuses tasks that wait for each other, or for one that isn't there", () => {
		assert.throws(() => changed(list([], [1]), 1, { after: [2] }), RuleError);
		assert.throws(() => list([1]), RuleError);
		assert.throws(() => list([7]), /isn't there/);
	});

	it("lets go of what waited for a task taken off", () => {
		assert.deepEqual(without(list([], [1]), 1)[0]?.after, []);
	});
});
