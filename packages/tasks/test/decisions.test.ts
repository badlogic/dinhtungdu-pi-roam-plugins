// What only the person can decide, on a real server: asked by a piece and by the conversation, as a request of Pi's own;
// answered on its card, in the Inbox or in words; talked about without an answer; changed until something was built on it.
process.env.TASKS_LOOK_MS = "3600000";
process.env.TASKS_GATHER_MS = "3000";

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { Request, RequestInbox, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Decision, Task } from "../contract.ts";
import { asked, canChange, gone, openOf } from "../decisions.ts";
import { fromV7 } from "../stored.ts";
import { type Any, pause, type World, world } from "./world.ts";

const S = "s1" as WorkspaceId;
const given = { task: 1, session: S, question: "Which carrier?", options: ["DHL", "UPS"], because: "", unanswered: "" };

describe("the rules", () => {
	it("ask once, keep the oldest first, and close what no longer matters", () => {
		const first = asked([], given, 1);
		const second = asked(first.decisions, { ...given, question: "Euro or dollar?" }, 2);
		assert.deepEqual(
			openOf(second.decisions).map(({ id }) => id),
			[1, 2],
		);
		// The same question, a little differently written, takes the place of the first.
		const again = asked(second.decisions, { ...given, question: "which  carrier" }, 3);
		assert.deepEqual(
			again.replaced.map(({ id }) => id),
			[1],
		);
		assert.deepEqual(
			openOf(again.decisions).map(({ id }) => id),
			[2, 3],
		);
		const piece = (state: string, session = S) => [{ id: 1, state, session }] as unknown as Task[];
		assert.equal(gone(again.decisions, piece("working")).length, 0);
		assert.equal(gone(again.decisions, piece("done")).length, 2);
		assert.equal(gone(again.decisions, piece("needs", "s2" as WorkspaceId)).length, 2);
		assert.equal(gone(again.decisions, []).length, 2);
		assert.equal(gone([{ ...again.decisions[1], task: 0 } as Decision], []).length, 0, "the conversation's stay");
	});

	it("let an answer be changed until it was built on", () => {
		assert.equal(canChange({ state: "answered", built: false }), true);
		assert.equal(canChange({ state: "answered", built: true }), false);
		assert.equal(canChange({ state: "open", built: false }), false);
	});

	it("take over the questions that were open before", () => {
		const task = {
			id: 4,
			state: "needs",
			trouble: "",
			session: S,
			note: "Euro?",
			options: ["Yes"],
			at: 5,
			pictures: [],
		};
		const { decisions } = fromV7({ tasks: [task, { ...task, id: 5, trouble: "failed" }] } as Any);
		assert.deepEqual(
			decisions.map(({ task, question, at, state }) => [task, question, at, state]),
			[[4, "Euro?", 5, "open"]],
		);
	});
});

describe("a decision", () => {
	let w: World;
	let shop: Awaited<ReturnType<World["project"]>>;
	beforeEach(async () => {
		w = await world();
		shop = await w.project("Shop");
	});
	afterEach(() => w?.close());

	const all = () => shop.held(async (held) => held.decisions.value as readonly Decision[]);
	const decision = (what: string, is: (one: Decision) => boolean) =>
		w.eventually(what, async () => (await all()).find(is));
	const find = (decision: number, session: WorkspaceId): Promise<number> =>
		shop.run(async (run, ctx) => (await run.find({ decision, session }, ctx)).entry);
	const inbox = () => w.asOwner(async (ctx) => (await ctx.get(RequestInbox, {})).count({}, ctx));
	const answersHeard = (session: WorkspaceId) =>
		w.control(session, async (held, ctx) => (await held.answer({ entries: 50 }, ctx)).answers.length);
	const QUESTION = { question: "Which carrier?", options: ["DHL", "UPS"], because: "It is set up already" };
	const ask = async (title = "Ship", question: Any = QUESTION) => {
		await w.leave(title, ["need", question]);
		await shop.lead(["start", { pieces: [{ title, brief: "s" }] }]);
		return decision("asked", (one) => one.question === question.question && one.request !== "");
	};

	it("of a piece waits in the Inbox, its card and its count, and a press brings the answer to the piece at once", async () => {
		const one = await ask();
		assert.deepEqual([one.task, one.state, one.because], [1, "open", QUESTION.because]);
		assert.equal((await shop.piece(1, "needs")).note, QUESTION.question);
		assert.equal(await inbox(), 1);
		const [news] = await shop.entries("news", 1);
		assert.deepEqual([news?.data.lines[0].task, news?.data.lines[0].at], [1, one.at]);
		assert.match(news?.text ?? "", /decision 1: Which carrier\? \(DHL \/ UPS\)/);
		assert.ok((await find(one.id, shop.conversation)) > 0, "its card is found in the chat");
		assert.ok((await find(one.id, one.session)) > 0, "and in the session that asked");

		await w.idle(one.session);
		const done = await w.leave("Ship", ["finish", { note: "By DHL." }]);
		await shop.run((run, ctx) => run.decide({ decision: one.id, text: "DHL" }, ctx));
		await done();
		await shop.piece(1, "done");
		const now = await decision("answered", ({ state }) => state === "answered");
		assert.equal(now.answer, "DHL");
		assert.equal(await inbox(), 0);
		// Its work is finished by it: too late for another answer.
		await decision("built on", ({ built }) => built);
		await assert.rejects(
			shop.run((run, ctx) => run.decide({ decision: one.id, text: "UPS" }, ctx)),
			/built on already/,
		);
	});

	it("is answered in the Inbox too, with no page open, and once only", async () => {
		const one = await ask();
		await w.idle(one.session);
		const done = await w.leave("Ship", ["finish", { note: "By UPS." }]);
		await w.asOwner(async (ctx) => {
			const request = await ctx.get(Request, { request: one.request as never });
			await (request as Any).answer({ answer: { text: "UPS" } }, ctx);
		});
		await done();
		assert.equal((await decision("answered", ({ state }) => state === "answered")).answer, "UPS");
		assert.equal((await all())[0]?.answers, 1);
	});

	it("stays open while it is only talked about, and is decided in words by the person's message alone", async () => {
		const one = await ask();
		await shop.entries("news", 1);
		await w.idle(one.session);
		const [told] = await shop.lead(["tell", { task: 1, text: "What does UPS cost?" }]);
		assert.ok(told?.ok, told?.no);
		// It answered, and waits on: the conversation hears what it said.
		const news = await shop.entries("news", 2);
		assert.match(news[1]?.text ?? "", /still waits for its decision: Done\./);
		assert.deepEqual(news[1]?.data.lines, [], "no second card");
		assert.equal((await shop.piece(1, "needs")).note, QUESTION.question);
		assert.equal((await all())[0]?.state, "open");
		assert.equal(await inbox(), 1);

		const [no] = await shop.leadUnasked(["decide", { decision: one.id, answer: "DHL" }]);
		assert.match(no?.no ?? "", /only the person's own message/);
		await w.leave("Ship", ["bash", { command: "sleep 20" }]);
		const [yes] = await shop.lead(["decide", { decision: one.id, answer: "DHL, but tracked" }]);
		assert.ok(yes?.ok, yes?.no);
		assert.equal((await decision("answered", ({ state }) => state === "answered")).answer, "DHL, but tracked");
		await shop.piece(1, "working");
		await w.eventually("out of the Inbox", async () => (await inbox()) === 0);
	});

	it("can be changed until the piece changed a file", async () => {
		const one = await ask();
		await w.idle(one.session);
		const press = (text: string) => shop.run((run, ctx) => run.decide({ decision: one.id, text }, ctx));
		await press("DHL");
		await w.idle(one.session);
		await press("UPS");
		assert.deepEqual(
			(await all()).map(({ answer, answers, built }) => [answer, answers, built]),
			[["UPS", 2, false]],
		);
		await w.idle(one.session);
		assert.ok((await answersHeard(one.session)) >= 3, "both answers reached it");
		const wrote = await w.leave("Ship", ["bash", { command: "echo ups >> cart.txt" }]);
		await shop.lead(["tell", { task: 1, text: "Go on." }]);
		await wrote();
		await shop.tick();
		await decision("built on", ({ built }) => built);
		await assert.rejects(press("DHL"), /built on already/);
	});

	it("of the conversation itself stands in its chat, and its answer reaches it; several wait, the oldest first", async () => {
		const [first, second] = await shop.lead(
			["need", { ...QUESTION, unanswered: "nothing is sent" }],
			["need", { question: "Launch on Friday?" }],
		);
		assert.deepEqual([first?.ok.decision, second?.ok.decision], [1, 2], first?.no);
		await w.eventually("both", async () => (await inbox()) === 2);
		assert.deepEqual(
			openOf(await all()).map(({ task, question }) => [task, question]),
			[
				[0, "Which carrier?"],
				[0, "Launch on Friday?"],
			],
		);
		await w.eventually("its card", async () => (await find(2, shop.conversation)) > 0);
		await shop.run((run, ctx) => run.decide({ decision: 1, text: "DHL" }, ctx));
		const [heard] = await shop.entries("decided", 1);
		assert.match(heard?.text ?? "", /The answer to your question "Which carrier\?": DHL/);
		await w.idle(shop.conversation);
		// Once it begins work on it, that answer stands.
		const kept = await decision("answered", ({ state }) => state === "answered");
		assert.equal(canChange(kept), true, JSON.stringify(kept));
		await shop.lead(["start", { pieces: [{ title: "Pay", brief: "p" }] }]);
		assert.equal((await all())[0]?.built, true);
		assert.equal(await inbox(), 1);
	});

	it("goes from the Inbox once its piece is taken away or stopped, and is Pi's to make when declined", async () => {
		const one = await ask();
		await shop.run((run, ctx) => run.stop({ task: 1 }, ctx));
		await decision("closed", ({ state }) => state === "closed");
		await w.eventually("out of the Inbox", async () => (await inbox()) === 0);
		await assert.rejects(
			shop.run((run, ctx) => run.decide({ decision: one.id, text: "DHL" }, ctx)),
			/no longer open/,
		);
		const other = await ask("Pay", { question: "Euro or dollar?", options: ["Euro"] });
		await w.idle(other.session);
		await w.asOwner(async (ctx) => {
			const request = await ctx.get(Request, { request: other.request as never });
			await (request as Any).decline({}, ctx);
		});
		await decision("left", ({ state }) => state === "left");
	});

	it("answered while Pi was off is heard once it is back", async () => {
		const one = await ask();
		await w.idle(one.session);
		await w.restart();
		await pause(200);
		await w.leave("Ship", ["bash", { command: "sleep 5" }]);
		await w.asOwner(async (ctx) => {
			const request = await ctx.get(Request, { request: one.request as never });
			await (request as Any).answer({ answer: { text: "DHL" } }, ctx);
		});
		assert.equal((await decision("answered", ({ state }) => state === "answered")).answer, "DHL");
	});
});
