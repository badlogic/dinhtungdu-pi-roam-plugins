import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Task } from "../contract.ts";
import { added, changed, isBig, moved, RuleError, startable, without, workedOn } from "../rules.ts";
import { fromV1, fromV3 } from "../stored.ts";

const ROOM = { atOnce: 2 };
const list = (...after: number[][]): Task[] =>
	added(
		[],
		after.map((one, at) => ({ title: `T${at + 1}`, brief: "b", after: one })),
		0,
	).tasks;
const ids = (tasks: readonly Task[]) => tasks.map(({ id }) => id);

describe("what may begin", () => {
	it("begins the first ones there is room for, in order", () => {
		const tasks = list([], [], []);
		assert.deepEqual(ids(startable(tasks, ROOM)), [1, 2]);
		assert.deepEqual(ids(startable(moved(tasks, 1, "working", "", 1), ROOM)), [2]);
	});

	it("keeps one waiting until everything before it is done", () => {
		let tasks = list([], [], [1, 2]);
		for (const state of ["working", "needs", "review", "stopped", "proposed"] as const) {
			tasks = moved(moved(tasks, 1, "done", "", 1), 2, state, "", 1);
			assert.deepEqual(ids(startable(tasks, ROOM)), []);
		}
		assert.deepEqual(ids(startable(moved(tasks, 2, "done", "", 1), ROOM)), [3]);
	});

	it("begins nothing the person hasn't said yes to", () => {
		assert.deepEqual(startable(added([], [{ title: "A", brief: "b" }], 0, "proposed").tasks, ROOM), []);
	});

	it("asks from the third piece on, for what the agent finds large, and never when that is off", () => {
		assert.equal(isBig(2, false, { asks: true }), false);
		assert.equal(isBig(3, false, { asks: true }), true);
		assert.equal(isBig(1, true, { asks: true }), true);
		assert.equal(isBig(30, true, { asks: false }), false);
	});
});

describe("the pieces", () => {
	it("count on from the highest number, also after one was taken away", () => {
		const tasks = without(list([], [], [2]), 1);
		assert.deepEqual(added(tasks, [{ title: "N", brief: "b", after: [3] }], 0).ids, [4]);
	});

	it("refuse to wait for each other, or for one that isn't there", () => {
		assert.throws(() => changed(list([], [1]), 1, { after: [2] }), RuleError);
		assert.throws(() => list([1]), RuleError);
		assert.throws(() => list([7]), /isn't there/);
	});

	it("let go of the one taken away, and of a question's answers once it is answered", () => {
		assert.deepEqual(without(list([], [1]), 1)[0]?.after, []);
		const asked = changed(list([]), 1, { state: "needs", options: ["Yes"] });
		assert.deepEqual(moved(asked, 1, "working", "", 1)[0]?.options, []);
	});
});

it("counts only the time a piece was worked on, over a question and a stop", () => {
	let tasks = moved(list([]), 1, "working", "", 1_000);
	tasks = moved(tasks, 1, "needs", "Euro?", 4_000);
	assert.equal(tasks[0]?.worked, 3_000);
	tasks = moved(tasks, 1, "working", "", 60_000);
	assert.equal(workedOn(tasks[0] as Task, 61_000), 4_000);
	tasks = moved(moved(tasks, 1, "stopped", "", 62_000), 1, "working", "", 90_000);
	assert.equal(moved(tasks, 1, "done", "There.", 95_000)[0]?.worked, 10_000);
	assert.equal(changed(tasks, 1, { state: "waiting", at: 99_000, worked: 0 })[0]?.worked, 0);
});

it("reads a list of version 1: nothing in it begins without a yes, and what was stopped says so", () => {
	const task = { title: "T", brief: "b", after: [], session: null, at: 1 };
	const { tasks, settings } = fromV1({
		tasks: [
			{ ...task, id: 1, state: "waiting", note: "" },
			{ ...task, id: 2, state: "needs", note: "It was stopped." },
			{ ...task, id: 3, state: "needs", note: "Euro?" },
			{ ...task, id: 4, state: "done", note: "There." },
		],
		settings: { running: true, atOnce: 3, lands: true },
		nudged: [],
	});
	assert.deepEqual(
		tasks.map(({ state }) => state),
		["proposed", "stopped", "needs", "done"],
	);
	assert.deepEqual(startable(tasks, settings), []);
	assert.equal(settings.asks, true);
});

it("reads work of version 3: nothing was said to its pieces before they began", () => {
	const { said: _said, ...old } = list([])[0] as Task;
	const read = fromV3({
		tasks: [old],
		settings: { atOnce: 3, lands: true, asks: true, rules: "" },
		conversation: null,
		unheard: [],
		nudged: [],
	});
	assert.deepEqual(read.tasks, [{ ...old, said: [] }]);
});
