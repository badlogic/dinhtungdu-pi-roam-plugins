import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CALM, type Task } from "../contract.ts";
import {
	added,
	ahead,
	changed,
	finished,
	isBig,
	isRunaway,
	moved,
	noted,
	QUIET,
	RUNAWAY,
	RuleError,
	startable,
	tidied,
	without,
	workedOn,
} from "../rules.ts";
import { fromV1, fromV3, fromV5, fromV10, type Stored } from "../stored.ts";

const list = (...after: number[][]): Task[] =>
	added(
		[],
		after.map((one, at) => ({ title: `T${at + 1}`, brief: "b", after: one })),
		0,
	).tasks;
const ids = (tasks: readonly Task[]) => tasks.map(({ id }) => id);

describe("what may begin", () => {
	it("begins all that nothing holds back, in order, by what the machine carries and no number", () => {
		const tasks = list([], [], [], []);
		assert.deepEqual(ids(startable(tasks, "calm")), [1, 2, 3, 4]);
		assert.deepEqual(ids(startable(tasks, "busy")), [1, 2, 3, 4]);
		assert.deepEqual(startable(tasks, "full"), []);
		const held = changed(changed(tasks, 1, { wait: CALM }), 2, { wait: "Until Ann saw it" });
		assert.deepEqual(ids(startable(held, "calm")), [1, 3, 4]);
		assert.deepEqual(ids(startable(held, "busy")), [3, 4]);
		assert.deepEqual(ids(startable(ahead(tasks, 3), "calm")), [3, 1, 2, 4]);
	});

	it("stops a start without end, until a person says something", () => {
		const begun = Array.from({ length: RUNAWAY }, (_, at) => at + 10);
		assert.equal(isRunaway({ begun, heard: 0 }), true);
		assert.equal(isRunaway({ begun, heard: 10 }), false);
	});

	it("keeps one waiting until everything before it is done", () => {
		let tasks = list([], [], [1, 2]);
		for (const state of ["working", "needs", "review", "stopped", "proposed"] as const) {
			tasks = moved(moved(tasks, 1, "done", "", 1), 2, state, "", 1);
			assert.deepEqual(ids(startable(tasks, "calm")), []);
		}
		assert.deepEqual(ids(startable(moved(tasks, 2, "done", "", 1), "calm")), [3]);
	});

	it("begins nothing the person hasn't said yes to", () => {
		assert.deepEqual(startable(added([], [{ title: "A", brief: "b" }], 0, "proposed").tasks, "calm"), []);
	});

	it("asks for what the agent finds it should, and from the third piece on where a person turned that on", () => {
		assert.equal(isBig(2, false, { asks: true }), false);
		assert.equal(isBig(3, false, { asks: true }), true);
		assert.equal(isBig(1, true, { asks: true }), true);
		assert.equal(isBig(30, false, { asks: false }), false);
		assert.equal(isBig(1, true, { asks: false }), true);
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
	assert.deepEqual(startable(tasks, "calm"), []);
	assert.equal(settings.asks, false, "it starts without a press from now on");
	assert.equal("atOnce" in settings, false);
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
	// And of version 4: trusted, and tidied, with nothing to press.
	assert.equal(read.trusted, true);
	assert.equal(read.settings.archives, true);
});

it("reads work of version 5: big work starts without a press, nothing counts how many, and the rest stays", () => {
	const { wait, trouble, request, cost, model, pictures, landed, ...old } = list([])[0] as Task;
	const read = fromV5({
		tasks: [old],
		settings: { atOnce: 6, lands: false, asks: true, rules: "Never on Fridays.", archives: false },
		conversation: null,
		unheard: [1],
		nudged: [],
		trusted: false,
		away: [],
		known: [],
	});
	assert.deepEqual(read.settings, { lands: false, asks: false, rules: "Never on Fridays.", archives: false });
	assert.deepEqual(read.tasks, [{ ...old, wait, trouble, request, cost, model, pictures, landed }]);
	assert.deepEqual([read.trusted, read.unheard, read.watch.next], [false, [1], 0]);
});

describe("finished sessions", () => {
	const at = 1_000;
	const session = "s1" as WorkspaceId;
	const work = (change: Partial<Task> = {}, rest: Partial<Pick<Stored, "unheard" | "away" | "settings">> = {}) => ({
		tasks: changed(list([]), 1, { state: "done", session, at, ...change }),
		unheard: [],
		away: [],
		settings: { lands: true, asks: true, rules: "", archives: true },
		...rest,
	});
	const seen = { live: new Set([session]), alone: new Set([session]) };

	it("go once they were left alone for ten minutes, and not before", () => {
		const first = tidied(work(), finished(work()), { ...seen, now: 5_000 });
		assert.deepEqual(first, { away: [{ session, at, since: 5_000, put: false }], due: [] });
		const later = work({}, { away: first.away });
		assert.deepEqual(tidied(later, finished(later), { ...seen, now: 5_000 + QUIET - 1 }).due, []);
		assert.deepEqual(tidied(later, finished(later), { ...seen, now: 5_000 + QUIET }), {
			away: [{ session, at, since: 5_000, put: true }],
			due: [session],
		});
	});

	it("start counting anew when somebody is at them, or something is left in them", () => {
		const waited = work({}, { away: [{ session, at, since: 0, put: false }] });
		const busy = tidied(waited, finished(waited), { live: seen.live, alone: new Set(), now: QUIET * 2 });
		assert.deepEqual(busy, { away: [], due: [] });
	});

	it("stay while their piece isn't done, its end wasn't told, or nobody wants them put away", () => {
		for (const state of ["working", "needs", "review", "stopped"] as const)
			assert.deepEqual(finished(work({ state })), [], state);
		assert.deepEqual(finished(work({}, { unheard: [1] })), []);
		assert.deepEqual(finished(work({ session: null })), []);
		const { settings } = work();
		assert.deepEqual(finished(work({}, { settings: { ...settings, archives: false } })), []);
	});

	it("stay out once a person took them out again, until their piece is worked on anew", () => {
		const away = [{ session, at, since: 0, put: true }];
		const back = work({}, { away });
		assert.deepEqual(finished(back), []);
		assert.deepEqual(tidied(back, [], { ...seen, now: QUIET * 9 }), { away, due: [] });
		const anew = work({ at: 9_000 }, { away });
		assert.equal(finished(anew).length, 1);
		assert.deepEqual(tidied(anew, finished(anew), { ...seen, now: 9_500 }).away, [
			{ session, at: 9_000, since: 9_500, put: false },
		]);
	});
});

it("keeps a register of a project's sessions, and writes it only when a name or a place changed", () => {
	const [a, b] = ["a", "b"].map((id) => ({ session: id as WorkspaceId, name: id, parent: "p" as WorkspaceId, at: 1 }));
	const known = noted([], [a!, b!]);
	assert.equal(noted(known, [{ ...a!, at: 9 }]), known, "used again is no news");
	assert.deepEqual(noted(known, [{ ...a!, name: "A" }]), [b, { ...a, name: "A" }]);
	assert.equal(noted(known, []), known, "one that is gone, or in the Archive, is still known");
});

it("keeps the work of a list that had points, a proof and a piece being tried", () => {
	const point = { text: "It counts", standing: "proven", note: "It says 2", picture: "" };
	const [first, second, third] = list([], [], []);
	const old = {
		tasks: [
			{ ...first!, state: "done", note: "It counts.", points: [point], proof: "over" },
			{ ...second!, state: "working", note: "Said to be done", points: [point], proof: "trying" },
			{ ...third!, points: [], proof: "" },
		],
		nudged: [],
	} as unknown as Parameters<typeof fromV10>[0];
	assert.deepEqual(fromV10(old).tasks, [
		{ ...first!, state: "done", note: "It counts." },
		{ ...second!, state: "working", note: "" },
		third,
	]);
});
