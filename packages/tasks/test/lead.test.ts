// A day's work as the project's conversation does it, by its own tools alone: say more while a piece works, answer,
// order what waits, look at what came of it, take it back. On a real server, in real repositories.
process.env.TASKS_LOOK_MS = "3600000";

process.env.TASKS_GATHER_MS = "3000";

import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { Request, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { callAnswer } from "@earendil-works/pi-roam/v1/testing";
import { withAgent } from "../where.ts";
import { type Any, git, pause, type World, world } from "./world.ts";

let w: World;
type Project = Awaited<ReturnType<World["project"]>>;
let shop: Project;
beforeEach(async () => {
	w = await world();
	shop = await w.project("Shop");
});
afterEach(() => w?.close());

const sh = (command: string) => ["bash", { command }] as const;
const change = (line: string, message: string) =>
	sh(`echo "${line}" >> cart.txt && git add -A && git commit -qm "${message}"`);

describe("words to a piece", () => {
	it("reach it while it works, after it, or in place of it, and say how; it isn't done while some wait", async () => {
		const first = await w.leave("Pay", sh("sleep 12"));
		await shop.lead(["start", { pieces: [{ title: "Pay", brief: "Cards." }] }]);
		const { session } = await shop.piece(1, "working");
		await pause(500);
		const [now] = await shop.lead(["tell", { task: 1, text: "In euro." }]);
		assert.equal(now?.ok.how, "now", JSON.stringify(now));
		await first();
		// Its turn went on with the words in it: it ended once, not twice.
		await w.idle(session as WorkspaceId);
		const said = await w.control(session as WorkspaceId, (held, ctx) => held.answer({ entries: 50 }, ctx));
		assert.equal(said.answers.filter(({ author }) => author?.kind === "plugin").length >= 1, true);

		const finishing = await w.leave("Pay", sh("sleep 6"), ["finish", { note: "Cards work." }]);
		await shop.lead(["tell", { task: 1, text: "Go on." }]);
		await pause(300);
		const [after] = await shop.lead(["tell", { task: 1, text: "And a receipt.", when: "after" }]);
		assert.equal(after?.ok.how, "after");
		const [, not] = await finishing();
		assert.equal(not?.ok.done, false);
		assert.match(not?.ok.next, /more was said to you/);
		const last = await w.leave("Pay", ["finish", { note: "With a receipt." }]);
		await last();
		assert.equal((await shop.piece(1, "done")).note, "With a receipt.");

		await w.leave("Pay", sh("sleep 30"));
		await shop.lead(["tell", { task: 1, text: "Refunds too." }]);
		await shop.piece(1, "working");
		await pause(700);
		const begun = Date.now();
		const [instead] = await shop.lead(["tell", { task: 1, text: "No, leave refunds.", when: "instead" }]);
		assert.equal(instead?.ok.how, "instead");
		await w.idle(session as WorkspaceId);
		assert.ok(Date.now() - begun < 15_000, "what it was at was stopped");
		assert.notEqual((await shop.tasks())[0]?.state, "stopped");
	});

	it("set a finished one working again, and what comes of them is news, also when a person says them there", async () => {
		await w.leave("Pay", ["finish", { note: "Cards work." }]);
		await shop.lead(["start", { pieces: [{ title: "Pay", brief: "Cards." }] }]);
		const { session } = await shop.piece(1, "done");
		await shop.entries("news", 1);
		await w.idle(shop.conversation);
		await w.leave("Pay", sh("sleep 1"));
		await w.say(session as WorkspaceId, "How do I try it?");
		await shop.piece(1, "working");
		const again = await shop.piece(1, "done");
		assert.equal(again.note, "Done.", "what it answered");
		assert.equal((await shop.entries("news", 2)).length, 2);
	});
});

it("decides what runs when: holds, orders, changes and begins, and a held one says why", async () => {
	const held = "Until Ann saw the first";
	const [started] = await shop.lead([
		"start",
		{
			pieces: [
				{ title: "A", brief: "a", wait: held },
				{ title: "B", brief: "b", wait: held },
				{ title: "C", brief: "c", after: [1] },
			],
		},
	]);
	assert.deepEqual(started?.ok.ids, [1, 2, 3], started?.no);
	assert.deepEqual(
		(await shop.tasks()).map(({ state, wait }) => [state, wait]),
		[
			["waiting", held],
			["waiting", held],
			["waiting", ""],
		],
	);
	const [, , read] = await shop.lead(
		["change", { task: 2, first: true, title: "Bee", brief: "b, and more" }],
		["change", { task: 3, after: [], wait: "Later" }],
		["read", {}],
	);
	assert.deepEqual(
		read?.ok.tasks.map((one: Any) => [one.id, one.title]),
		[
			[2, "Bee"],
			[1, "A"],
			[3, "C"],
		],
	);
	assert.match(read?.ok.tasks[0].says, /held back .*Until Ann/);
	const [begun, , loop, gone] = await shop.lead(
		["change", { task: 2, begin: true }],
		["change", { task: 1, wait: "" }],
		["change", { task: 3, after: [3] }],
		["change", { task: 9, first: true }],
	);
	assert.ok(begun?.ok, begun?.no);
	assert.match(loop?.no ?? "", /wait for each other/);
	assert.match(gone?.no ?? "", /no piece 9/);
	await shop.piece(2, "working");
	await shop.piece(1, "working");
	const [late] = await shop.lead(["change", { task: 2, brief: "x" }]);
	assert.match(late?.no ?? "", /has begun/);
	await shop.piece(3, "waiting");
});

it("begins what it proposed only once the person said yes", async () => {
	await shop.lead(["start", { pieces: [{ title: "Big", brief: "b" }], ask: true }]);
	await shop.piece(1, "proposed");
	const [no] = await shop.leadUnasked(["change", { task: 1, begin: true }]);
	assert.match(no?.no ?? "", /only a person's own message/);
	await shop.piece(1, "proposed");
	const [yes] = await shop.lead(["change", { task: 1, begin: true }]);
	assert.ok(yes?.ok, yes?.no);
	await shop.piece(1, "working");
});

it("sees one piece's work closely: commits, files, cost, what its agent said, and pictures that stay", async () => {
	const png = Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
		"base64",
	);
	await writeFile(join(w.top, "after.png"), png);
	await writeFile(join(w.top, "before.png"), png);
	await w.leave("Pay", change("card", "Take cards"), sh("echo x > left.txt"), sh("sleep 8"));
	await shop.lead(["start", { pieces: [{ title: "Pay", brief: "Cards." }] }]);
	const { session } = await shop.piece(1, "working");
	await pause(1_200);
	const [going] = await shop.lead(["look", { task: 1 }]);
	assert.match(going?.ok.says, /^working for/);
	assert.deepEqual(going?.ok.uncommitted, ["left.txt"], JSON.stringify(going));
	assert.match(going?.ok.commits[0], /Take cards/);
	assert.deepEqual(going?.ok.files, ["M cart.txt"]);
	await w.idle(session as WorkspaceId);
	const done = await w.leave("Pay", sh("rm left.txt"), [
		"finish",
		{
			note: "Cards.",
			pictures: [{ path: join(w.top, "after.png"), before: join(w.top, "before.png") }, { path: "none.png" }],
		},
	]);
	// One that isn't there is said, and nothing is finished by it.
	await shop.lead(["tell", { task: 1, text: "Finish." }]);
	const [, refused] = await done();
	assert.equal(refused?.ok.done, false);
	assert.match(refused?.ok.next, /none\.png: there is no such file/);
	await w.idle(session as WorkspaceId);
	// It ended its turn without a finish, and was asked once how it went.
	await shop.piece(1, "needs");
	const again = await w.leave("Pay", [
		"finish",
		{ note: "Cards.", pictures: [{ path: join(w.top, "after.png"), before: join(w.top, "before.png") }] },
	]);
	await shop.lead(["tell", { task: 1, text: "Finish." }]);
	assert.equal((await again())[0]?.ok.done, true);
	const piece = await shop.piece(1, "done");
	assert.equal(piece.pictures.length, 1);
	assert.equal(piece.landed.length, 1);
	const [news] = await shop.entries("news", 1);
	assert.match(news?.text ?? "", /It has a picture: look at it, then `show/);
	// The conversation looks before it shows.
	const [blind, seen, own, shown] = await shop.lead(
		["show", {}],
		["look", { task: 1 }],
		["look", { session: shop.conversation }],
		["show", {}],
	);
	assert.match(blind?.no ?? "", /Look at them yourself first/);
	assert.ok(shown?.ok, shown?.no);
	assert.equal(shown.ok.shown.length, 1);
	assert.equal(shown.ok.shown[0].picture.before.width, 1);
	assert.match(seen?.ok.commits[0], /Take cards/);
	assert.equal(seen?.ok.pictures.length, 1);
	assert.equal(seen?.ok.answer.length > 0, true);
	assert.equal(typeof seen?.ok.cost, "number");
	assert.equal(seen?.ok.checks, "", "checks aren't on here");
	assert.ok(own?.ok, own?.no);
});

it("takes a landed piece back by a new commit, only when the person asks, and has a session do it where git can't", async () => {
	await w.leave("Pay", change("card", "Take cards"), ["finish", { note: "Cards." }]);
	await shop.lead(["start", { pieces: [{ title: "Pay", brief: "Cards." }] }]);
	await shop.piece(1, "done");
	// Its news is heard first: that turn would else make the calls, unasked.
	await shop.entries("news", 1);
	const [no] = await shop.leadUnasked(["undo", { task: 1 }]);
	assert.match(no?.no ?? "", /only a person's own message/);
	const before = await git(shop.folder, "rev-parse", "main");
	const [undone] = await shop.lead(["undo", { task: 1 }]);
	assert.deepEqual(undone?.ok, { task: 2, done: true }, undone?.no);
	assert.equal(await git(shop.folder, "show", "main:cart.txt"), "first");
	assert.equal(await git(shop.folder, "rev-parse", "main~1"), before, "on top of what was there");
	const [twice] = await shop.lead(["undo", { task: 1 }]);
	assert.match(twice?.no ?? "", /Nothing of piece 1/);

	await w.leave("Tax", change("tax", "Add tax"), ["finish", { note: "Tax." }]);
	await shop.lead(["start", { pieces: [{ title: "Tax", brief: "Tax." }] }]);
	await shop.piece(3, "done");
	await shop.entries("news", 2);
	await writeFile(join(shop.folder, "cart.txt"), "first\nmy tax\n");
	await git(shop.folder, "commit", "-qam", "Mine");
	const [hard] = await shop.lead(["undo", { task: 3 }]);
	assert.deepEqual(hard?.ok, { task: 4, done: false }, hard?.no);
	assert.match((await shop.tasks()).find(({ id }) => id === 4)?.brief ?? "", /git revert/);
});

it("runs a piece on another model or level when asked, before it begins and after", async () => {
	const other = await w.model("Other", [callAnswer("bash", { command: "sleep 20" })]);
	const { provider } = other;
	const model = "faux-thinking" as never;
	await shop.lead(["start", { pieces: [{ title: "Pay", brief: "Cards.", wait: "Soon" }] }]);
	await shop.lead(
		["change", { task: 1, model: { provider, model }, thinking: "low" }],
		["change", { task: 1, begin: true }],
	);
	const { session } = await shop.piece(1, "working");
	const modelNow = () =>
		w.asServer(async (ctx) => {
			return withAgent(
				session as WorkspaceId,
				async (agent, at) => {
					const all = await agent.settings.watch(at);
					const own = all.value.rows.find((row) => row.conversation === agent.main.value)?.model;
					await all.stop();
					return own ?? agent.model.value;
				},
				ctx,
			);
		});
	assert.deepEqual(await modelNow(), { provider, model, thinking: "low" });
	const [level] = await shop.lead(["change", { task: 1, thinking: "high" }]);
	assert.ok(level?.ok, level?.no);
	assert.deepEqual(await modelNow(), { provider, model, thinking: "high" });
});

describe("what a piece waits on the person with", () => {
	it("is a question that is told apart from another, and answered here", async () => {
		await w.leave("Pay", ["need", { question: "Euro or dollar?", options: ["Euro", "Dollar"] }]);
		await w.leave("Ship", ["need", { question: "Which carrier?" }]);
		await shop.lead([
			"start",
			{
				pieces: [
					{ title: "Pay", brief: "p" },
					{ title: "Ship", brief: "s" },
				],
			},
		]);
		await shop.piece(1, "needs");
		await shop.piece(2, "needs");
		const all = async () => (await shop.entries("news", 1)).flatMap(({ data }) => data.lines);
		await w.eventually("both", async () => (await all()).length === 2);
		assert.deepEqual((await all()).map((one: Any) => [one.task, one.what, one.at > 0]).sort(), [
			// By requests of Pi's own, which tell the person by themselves.
			[1, "asks", true],
			[2, "asks", true],
		]);
		const done = await w.leave("Pay", ["finish", { note: "In euro." }]);
		await shop.lead(["tell", { task: 1, text: "Euro" }]);
		await done();
		await shop.piece(1, "done");
		await shop.piece(2, "needs");
	});

	it("is a request of Pi's own in its session: told once, here, and it goes on once that is settled", async () => {
		await w.leave("Pay", [
			"pi__things__workspace__ask",
			{ question: "May I use the live key?", choices: ["Yes", "No"] },
		]);
		await shop.lead(["start", { pieces: [{ title: "Pay", brief: "p" }] }]);
		const asking = await shop.piece(1, "needs");
		assert.equal(asking.trouble, "asks");
		assert.notEqual(asking.request, "");
		await shop.tick();
		const [news] = await shop.entries("news", 1);
		assert.equal(news?.data.lines[0].request, asking.request);
		assert.match(news?.text ?? "", /Pi's own request/);
		const done = await w.leave("Pay", ["finish", { note: "With the live key." }]);
		await w.asOwner(async (ctx) => {
			const request = await ctx.get(Request, { request: asking.request as never });
			await (request as Any).answer({ answer: { text: "Yes" } }, ctx);
		});
		await done();
		await shop.piece(1, "done");
	});

	it("is a failure, with why and what can be done", async () => {
		await shop.lead([
			"start",
			{ pieces: [{ title: "Pay", brief: "p", model: { provider: "nowhere", model: "x" } }] },
		]);
		const failed = await shop.piece(1, "needs");
		assert.equal(failed.trouble, "failed");
		const [news] = await shop.entries("news", 1);
		assert.equal(news?.data.lines[0].what, "failed");
		assert.match(news?.text ?? "", /stopped by a failure: .*\n.*`again`/);
	});
});

it("answers what happened, what goes on and what it cost from one read, in few words", async () => {
	await w.leave("Pay", ["finish", { note: "Cards work." }]);
	await shop.lead(["start", { pieces: [{ title: "Pay", brief: "p".repeat(5_000) }] }]);
	await shop.piece(1, "done");
	const mine = await shop.own("Dark mode");
	const [read] = await shop.lead(["read", {}]);
	const now = read?.ok;
	assert.match(now.since.lines[0], /^1\. Pay: done .*Cards work\. \(\$\d/);
	assert.equal(typeof now.cost.pieces, "number");
	assert.equal(typeof now.cost.here, "number");
	assert.match(now.machines[0], /cores/);
	assert.deepEqual(
		now.others.map(({ session }: Any) => session),
		[mine],
	);
	assert.ok(JSON.stringify(now).length < 3_000, `as short as it can be: ${JSON.stringify(now).length}`);
});

it("reaches nothing of another project, and gives its own sessions' agents none of what is the conversation's", async () => {
	const other = await w.project("Other");
	await other.lead(["start", { pieces: [{ title: "Theirs", brief: "t", wait: "Soon" }] }]);
	const theirs = await other.own("Their own");
	const came = await shop.lead(
		["look", { session: theirs }],
		["tell", { session: theirs, text: "Hi." }],
		["stop", { session: other.conversation }],
		["tell", { session: other.conversation, text: "Hi." }],
		["tell", { task: 1, text: "Hi." }],
		["change", { task: 1, begin: true }],
		["take", { session: theirs, text: "Mine." }],
	);
	for (const one of came) assert.ok(one.no !== undefined, JSON.stringify(came));
	assert.equal((await other.tasks())[0]?.state, "waiting");
	const refused = await w.leave("Mine", ["wake", { minutes: 5, why: "x" }], ["undo", { task: 1 }], ["sessions", {}]);
	await w.say(await shop.own("Mine"), "Go.");
	for (const one of await refused()) assert.match(one.no ?? "", /only a project's own conversation/);
});

it("says how the project's checks stand where those are on", async () => {
	const other = await world(["checks"]);
	try {
		const kiosk = await other.project("Kiosk");
		await kiosk.lead(["start", { pieces: [{ title: "Pay", brief: "p" }] }]);
		await kiosk.piece(1, "working");
		const [seen] = await kiosk.lead(["look", { task: 1 }]);
		assert.match(seen?.ok.checks, /none are set/);
	} finally {
		await other.close();
	}
});
