// The conversation looking after the work by itself: its wake-ups, over a restart and when none was set, without a word
// where there is nothing to tell; what begins by how busy the machine is; and two projects that know nothing of each
// other. Fresh projects, with no rule of anyone's in them.
import { tmpdir } from "node:os";
import { join } from "node:path";

const MACHINE = join(tmpdir(), `tasks-machine-${process.pid}.json`);
process.env.TASKS_LOOK_MS = "3600000";
process.env.TASKS_MACHINE = MACHINE;
process.env.TASKS_RUNAWAY = "3";

process.env.TASKS_GATHER_MS = "3000";

import assert from "node:assert/strict";
import { rm, writeFile } from "node:fs/promises";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { InputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { callAnswer, callsAnswer } from "@earendil-works/pi-roam/v1/testing";
import { tasksPlugin } from "../plugin.ts";
import { type Any, pause, type World, world } from "./world.ts";

const MINUTE = 60_000;
/** The load over the last minutes, oldest first, as many minutes ago as it says. */
const machine = (...loads: readonly (readonly [ago: number, load: number])[]) =>
	writeFile(MACHINE, JSON.stringify(loads.map(([ago, load]) => ({ ago: ago * MINUTE, load }))));
const calm = () => machine([3, 1], [0, 1]);

let w: World;
type Project = Awaited<ReturnType<World["project"]>>;
let shop: Project;
beforeEach(async () => {
	await calm();
	w = await world();
	shop = await w.project("Shop");
});
afterEach(() => w?.close());
after(() => rm(MACHINE, { force: true }));

const bash = (command: string) => ["bash", { command }] as const;
const one = (title: string, more = {}) => ({ title, brief: `${title}.`, ...more });
const answeredAt = (session: WorkspaceId) =>
	w.asServer(async (ctx) => {
		const [facts] = await (await ctx.get(Things, {})).factsOf({ rows: [session] }, ctx);
		return (facts?.summary as { answeredAt: number } | undefined)?.answeredAt ?? 0;
	});

describe("a wake-up", () => {
	it("comes when it was set for, with how all stands, and one that finds nothing to tell says nothing", async () => {
		await w.leave("Pay", bash("sleep 25"));
		const [, first, second] = await shop.lead(
			["start", { pieces: [one("Pay"), one("Tax", { wait: "Until the prices are in" })] }],
			["wake", { minutes: 60, why: "An early one" }],
			["wake", { minutes: 10, why: "Pay should be there" }],
		);
		assert.ok(second?.ok.next < first?.ok.next, "the last one counts");
		await shop.tick(5 * MINUTE);
		await pause(300);
		await w.idle(shop.conversation);
		await pause(1_500);
		const before = await answeredAt(shop.conversation);
		assert.ok(before > 0);
		const heard = await w.leave("Shop", ["wake", { minutes: 20, why: "Pay again", quiet: true }]);
		await shop.tick(10.5 * MINUTE);
		assert.ok((await heard())[0]?.ok.next > 0);
		await w.idle(shop.conversation);
		const [woke, ...more] = await shop.entries("woke", 1);
		assert.deepEqual(more, []);
		assert.equal(woke?.data.why, "Pay should be there");
		assert.equal(woke?.data.late, 0);
		assert.match(woke?.text ?? "", /- 1\. Pay: working for .*last sign of life/);
		assert.match(woke?.text ?? "", /- 2\. Tax: held back for .*Until the prices are in/);
		assert.match(woke?.text ?? "", /cores/);
		await pause(1_500);
		assert.equal(await answeredAt(shop.conversation), before, "nothing new for the person to read");
	});

	it("is kept over a restart, says that it came late, and is none again after", async () => {
		await shop.lead(
			["start", { pieces: [one("Tax", { wait: "Until Monday" })] }],
			["wake", { minutes: 10, why: "Look at Tax" }],
			["wake", { after: [1], why: "Tell Ann the prices are right" }],
		);
		await w.restart();
		assert.equal((await shop.held(async (all) => all.outlook.value)).next > 0, true);
		await shop.tick(53 * MINUTE);
		const [woke] = await shop.entries("woke", 1);
		assert.match(woke?.text ?? "", /It comes 43m late/);
		assert.match(woke?.text ?? "", /Once 1 is done: Tell Ann/);
		assert.equal((await shop.held(async (all) => all.outlook.value)).next, 0);
		// What was agreed for when it is done comes then, after the restart too.
		await w.idle(shop.conversation);
		await w.leave("Tax", ["finish", { note: "Right." }]);
		await shop.lead(["change", { task: 1, begin: true }]);
		await shop.piece(1, "done");
		const [news] = await shop.entries("news", 1);
		assert.match(news?.text ?? "", /"Tax" is done: Right\.[\s\S]*to do now: Tell Ann the prices are right/);
		const [read] = await shop.lead(["read", {}]);
		assert.deepEqual(read?.ok.later, []);
	});

	it("comes by itself where none was set and a piece fell silent: once for the same, and never while it is at work", async () => {
		await w.leave("Pay", bash("sleep 25"));
		await shop.lead(["start", { pieces: [one("Pay")] }]);
		await shop.piece(1, "working");
		await shop.tick(10 * MINUTE);
		const busy = await w.leave("Shop", bash("sleep 3"));
		await w.say(shop.conversation, "Look something up.");
		await pause(600);
		await shop.tick(21 * MINUTE);
		await busy();
		await w.idle(shop.conversation);
		await shop.tick(22 * MINUTE);
		const [woke] = await shop.entries("woke", 1);
		assert.match(woke?.data.why, /"Pay" shows no sign of life/);
		await w.idle(shop.conversation);
		await shop.tick(40 * MINUTE);
		await pause(500);
		assert.equal((await shop.entries("woke", 1)).length, 1, "nothing changed since");
	});

	it("leaves another project alone, and its agents too", async () => {
		const other = await w.project("Other");
		await other.lead(["start", { pieces: [one("Theirs", { wait: "Soon" })] }]);
		await shop.lead(["start", { pieces: [one("Ours", { wait: "Soon" })] }], ["wake", { minutes: 5, why: "Ours" }]);
		await shop.tick(6 * MINUTE);
		await other.tick(6 * MINUTE);
		await shop.entries("woke", 1);
		await w.idle(other.conversation);
		const { answers } = await w.control(other.conversation, (held, ctx) => held.answer({ entries: 50 }, ctx));
		assert.equal(answers.length, 1, "only what it was asked");
		assert.equal((await other.tasks())[0]?.title, "Theirs");
		assert.equal((await other.held(async (all) => all.outlook.value)).next, 0);
	});
});

describe("a turn that is to end without a word", () => {
	const QUIET = `await tools.tung__tasks__list__wake({ quiet: true });`;
	const answers = (session: WorkspaceId) =>
		w.control(session, async (held, ctx) =>
			(await held.answer({ entries: 50 }, ctx)).answers.map(({ text }) => text),
		);

	it("does, asked by the project alone", async () => {
		const quiet = await w.project("Quiet", await w.model("Quiet", [callAnswer("codemode", { code: QUIET }), "Oh."]));
		await w.say(quiet.conversation, "Look at the work.", false);
		await pause(300);
		await w.idle(quiet.conversation);
		assert.deepEqual(await answers(quiet.conversation), []);
	});

	it("answers a person all the same, also when news came after them", async () => {
		const model = await w.model("Asked", [
			callAnswer("bash", { command: "sleep 2" }),
			callAnswer("codemode", { code: QUIET }),
			"Hello you.",
		]);
		const asked = await w.project("Asked", model);
		await w.say(asked.conversation, "Look at the work.", false);
		await pause(300);
		const steer = (author: InputAuthor, text: string) =>
			w.control(asked.conversation, (held, ctx) =>
				held.send({ text, author, requestId: text, whenBusy: "steer" }, ctx),
			);
		await steer({ kind: "person", person: w.owner.person, name: "Ann" }, "Hello?");
		await steer({ kind: "plugin", plugin: tasksPlugin.name, name: "Project" }, "Pay is done.");
		await w.idle(asked.conversation);
		assert.deepEqual(await answers(asked.conversation), ["Hello you."]);
	});

	it("goes on where something failed in the same step", async () => {
		const model = await w.model("Fails", [
			callsAnswer([
				{ tool: "codemode", args: { code: QUIET } },
				{ tool: "read", args: { path: "/tmp/there-is-no-such-file" } },
			]),
			"The file is gone.",
		]);
		const fails = await w.project("Fails", model);
		await w.say(fails.conversation, "Look at the work.", false);
		await pause(300);
		await w.idle(fails.conversation);
		assert.deepEqual(await answers(fails.conversation), ["The file is gone."]);
	});
});

describe("what the machine carries", () => {
	const busy = async () => (await shop.held(async (all) => all.outlook.value)).busy;
	const states = async () => (await shop.tasks()).map(({ state }) => state);

	it("holds nothing back in a busy moment, everything while it is too much for minutes, and goes on one by one", async () => {
		await machine([5, 1], [1, 1], [0, 30]);
		await shop.lead(["start", { pieces: [one("A"), one("B", { wait: "calm" })] }]);
		await shop.piece(1, "working");
		assert.deepEqual((await states())[1], "waiting", "what can wait for a calm moment does");
		await machine([4, 30], [2, 28], [0, 31]);
		const [started, read] = await shop.lead(["start", { pieces: [one("C"), one("D")] }], ["read", {}]);
		assert.match(started?.ok.next, /overloaded.*Load 31 on 8 cores.*begins? one now/s);
		assert.match(read?.ok.machines[0], /overloaded/);
		await pause(500);
		assert.deepEqual((await states()).slice(2), ["waiting", "waiting"]);
		assert.notEqual(await busy(), "");
		// One of them by name, all the same.
		const [named] = await shop.lead(["change", { task: 4, begin: true }]);
		assert.ok(named?.ok, named?.no);
		await shop.piece(4, "working");
		// Easing off isn't enough at once; then the next one, with nobody's turn spent on it.
		await machine([2, 30], [0, 14]);
		await shop.tick();
		assert.equal((await states())[2], "waiting");
		await calm();
		const { answers } = await w.control(shop.conversation, (held, ctx) => held.answer({ entries: 90 }, ctx));
		await shop.tick();
		assert.deepEqual((await states()).slice(1, 3).filter((state) => state === "waiting").length, 1);
		await shop.tick();
		assert.ok(!(await states()).includes("waiting"));
		assert.equal(await busy(), "");
		const after = await w.control(shop.conversation, (held, ctx) => held.answer({ entries: 90 }, ctx));
		assert.equal(after.answers.length, answers.length);
	});

	it("is as calm where it can't be read", async () => {
		await writeFile(MACHINE, "null");
		await w.leave("A", bash("sleep 20"));
		await w.leave("B", bash("sleep 20"));
		await shop.lead(["start", { pieces: [one("A"), one("B", { wait: "calm" })] }]);
		await shop.piece(1, "working");
		await shop.piece(2, "working");
		const [read] = await shop.lead(["read", {}]);
		assert.match(read?.ok.machines[0], /can't be read; 2 pieces/);
	});
});

it("stops a start that never ends, and leaves the rest to the person", async () => {
	await shop.lead(["start", { pieces: [one("A"), one("B"), one("C")] }]);
	await shop.piece(3, "working");
	await w.idle(shop.conversation);
	await pause(4_500);
	await w.idle(shop.conversation);
	// Nobody wrote since they began: what comes now is the conversation's own doing.
	const [more] = await shop.leadUnasked(["start", { pieces: [one("D"), one("E")] }]);
	assert.deepEqual(more?.ok.ids, [4, 5]);
	await shop.piece(4, "proposed");
	await shop.piece(5, "proposed");
	const said = async () =>
		(await w.control(shop.conversation, (held, ctx) => held.answer({ entries: 90 }, ctx))).answers.length;
	assert.ok((await said()) > 0);
	await shop.run((run, ctx) => run.start({ task: null }, ctx));
	await shop.piece(5, "working");
});

it("leaves a person in peace who talks with a piece in its own session, and goes on once they left", async () => {
	await w.leave("Pay", bash("sleep 4"));
	await shop.lead(["start", { pieces: [one("Pay")] }]);
	const { session } = await shop.piece(1, "working");
	await pause(1_000);
	await w.say(session as WorkspaceId, "What do you do here?");
	const talks = await shop.piece(1, "needs");
	assert.equal(talks.trouble, "talks");
	assert.equal(talks.note, "Done.", "what it answered them");
	await pause(4_500);
	assert.deepEqual(
		await w.control(shop.conversation, async (held, ctx) => (await held.answer({ entries: 50 }, ctx)).answers.length),
		1,
		"they know: no news",
	);
	const reminded = await w.leave("Pay", ["finish", { note: "Cards work." }]);
	await shop.tick(5 * MINUTE);
	assert.equal((await shop.tasks())[0]?.state, "needs");
	await shop.tick(11 * MINUTE);
	assert.equal((await reminded())[0]?.ok.done, true);
	await shop.piece(1, "done");
});

it("starts big work at once in a fresh project, and asks first where a person turned that on", async () => {
	const titles = ["A", "B", "C", "D"].map((title) => one(title, { wait: "Soon" }));
	const [begun] = await shop.lead(["start", { pieces: titles }]);
	assert.match(begun?.ok.next, /^Started/);
	await shop.run((run, ctx) => run.set({ asks: true }, ctx));
	const [asked] = await shop.lead(["start", { pieces: titles }]);
	assert.match(asked?.ok.next, /^Proposed/);
	assert.deepEqual(
		(await shop.tasks()).slice(4).map(({ state }: Any) => state),
		Array(4).fill("proposed"),
	);
});
