import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Task } from "../contract.ts";
import { machineLine, paceOf, type Reading, readingOf } from "../load.ts";
import { netDue, pieceSays, usualOf, worthALook } from "../report.ts";
import { added, changed, moved } from "../rules.ts";
import { isByItself } from "../words-by.ts";

const MINUTE = 60_000;
const at = (minute: number, load: number, more: Partial<Reading> = {}): Reading => ({
	at: minute * MINUTE,
	cores: 8,
	load,
	free: 6_000,
	memory: 16_384,
	pressed: false,
	diskGb: 40,
	browsers: 0,
	left: 0,
	...more,
});

describe("what a machine carries", () => {
	it("is too much only for minutes, and enough again once it clearly eased", () => {
		assert.equal(paceOf([at(0, 2)], "calm"), "calm");
		assert.equal(paceOf([at(0, 2), at(1, 30)], "calm"), "busy", "a moment");
		assert.equal(paceOf([at(0, 30), at(1, 30), at(2, 29)], "busy"), "full");
		assert.equal(paceOf([at(0, 30), at(1, 9), at(2, 29)], "busy"), "busy", "it eased in between");
		assert.equal(paceOf([at(0, 30), at(2, 29), at(3, 14)], "full"), "full", "easing off");
		assert.equal(paceOf([at(0, 30), at(2, 29), at(4, 9)], "full"), "busy");
		assert.equal(paceOf([at(4, 3)], "busy"), "calm");
		assert.equal(
			paceOf([at(0, 1, { pressed: true }), at(3, 1, { pressed: true })], "calm"),
			"full",
			"no memory left",
		);
	});

	it("counts as calm where nothing can be read", () => {
		assert.equal(paceOf([], "full"), "calm");
		assert.equal(readingOf("sh: not found", 1), undefined);
		assert.match(machineLine("Attic", undefined, "calm", { here: 1 }), /can't be read; 1 piece at work/);
	});

	it("is read from what macOS and Linux say", () => {
		const mac = readingOf("cores=8\nload=3.14\nmemory=16384\npressure=4\nfree=300\ndisk=48\nbrowsers=2\nleft=1\n", 5);
		assert.deepEqual(
			[mac?.cores, mac?.load, mac?.pressed, mac?.browsers, mac?.left, mac?.at],
			[8, 3.14, true, 2, 1, 5],
		);
		const linux = readingOf("cores=4\nload=0.5\nmemory=8000\nfree=200\ndisk=9\nbrowsers=0\nleft=0\n", 5);
		assert.equal(linux?.pressed, true);
	});

	it("is a line for each machine", () => {
		const lines = [
			machineLine("Your Mac", at(1, 12.34, { browsers: 3 }), "busy", { here: 2 }),
			machineLine("Attic", at(1, 0.2, { cores: 16 }), "calm", { here: 0 }),
		];
		assert.equal(
			lines[0],
			"Your Mac: busy. Load 12.3 on 8 cores, 5.9 of 16 GB memory free, 40 GB disk free, 2 pieces at work, 3 test browsers",
		);
		assert.match(lines[1] ?? "", /^Attic: has room\. Load 0\.2 on 16 cores/);
	});
});

const pieces = (count: number): Task[] =>
	added(
		[],
		Array.from({ length: count }, (_, nth) => ({ title: `T${nth + 1}`, brief: "b" })),
		0,
	).tasks;

describe("how long pieces take", () => {
	it("is the usual of those done, and says when the last ones took much longer", () => {
		const took = [10, 10, 12, 11, 30, 40, 35];
		const done = took.reduce(
			(all, minutes, nth) =>
				changed(all, nth + 1, {
					state: "done",
					at: nth + 1,
					worked: minutes * MINUTE,
					session: "s" as WorkspaceId,
				}),
			pieces(took.length),
		);
		const { usual, slower } = usualOf(done);
		assert.equal(usual, 12 * MINUTE);
		assert.equal(slower, true);
		assert.equal(usualOf(done.slice(0, 4)).slower, false);
		const going = moved([...done, ...pieces(8).slice(7)], 8, "working", "", 0)[7] as Task;
		const says = pieceSays(going, {
			all: done,
			usual,
			now: 32 * MINUTE,
			sign: { at: 29 * MINUTE, what: "runs npm test" },
		});
		assert.equal(says, "working for 32m (pieces here usually take 12m); last sign of life 3m ago: runs npm test");
	});
});

describe("a look nobody set", () => {
	const working = moved(pieces(2), 1, "working", "", 0);
	it("is worth it for a silent piece, one far over the usual, and one held back long", () => {
		assert.deepEqual(worthALook(working, new Map(), 19 * MINUTE), []);
		assert.match(worthALook(working, new Map(), 21 * MINUTE)[0]?.why ?? "", /no sign of life/);
		const alive = new Map([[1, { at: 89 * MINUTE, what: "" }]]);
		assert.match(worthALook(working, alive, 90 * MINUTE)[0]?.why ?? "", /far longer/);
		const held = changed(pieces(1), 1, { wait: "Later" });
		assert.match(worthALook(held, new Map(), 61 * MINUTE)[0]?.why ?? "", /held back/);
	});
	it("comes once for the same, and twice an hour at most", () => {
		const why = worthALook(working, new Map(), 21 * MINUTE);
		const now = 100 * MINUTE;
		const mark = netDue(why, { last: "", woken: [], now });
		assert.ok(mark !== undefined);
		assert.equal(netDue(why, { last: mark, woken: [], now }), undefined);
		assert.equal(netDue(why, { last: "", woken: [now - 50 * MINUTE, now - MINUTE], now }), undefined);
		assert.ok(netDue(why, { last: "", woken: [now - 70 * MINUTE, now - MINUTE], now }) !== undefined);
		assert.equal(netDue([], { last: mark, woken: [], now }), undefined);
	});
});

it("says on the project's page nothing of what the conversation does by itself", () => {
	const entry = (kind: string, role: string) => ({ kind, model: [{ role, content: [] }] });
	const view = (...kinds: string[]) => ({
		entries: kinds.map((kind) => entry(kind, kind === "pi.assistant" ? kind.slice(3) : "user")),
	});
	assert.equal(isByItself(view("pi.harness.input", "pi.assistant", "tung.tasks.woke", "pi.assistant")), true);
	assert.equal(isByItself(view("tung.tasks.news")), true);
	assert.equal(isByItself(view("tung.tasks.woke", "pi.assistant", "pi.harness.input")), false);
	assert.equal(isByItself(null), false);
});
