// A conversation of Pi's with the real Claude Code, against a stand-in for Anthropic's server.
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import type { Message } from "@earendil-works/pi-roam/v1/worker";
import { cached, call, failing, text, told } from "./anthropic.ts";
import { HAIKU, PNG, result, rig, SONNET, system, tool, user } from "./rig.ts";

let open: Awaited<ReturnType<typeof rig>> | undefined;
const make = async (...args: Parameters<typeof rig>) => {
	open = await rig(...args);
	return open;
};
afterEach(async () => {
	await open?.close();
	open = undefined;
});
const TIME = { timeout: 45_000 };
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

it("answers in words as they come, with Pi's prompt and nothing of Claude Code's own", TIME, async () => {
	const r = await make(() => ({
		blocks: [{ type: "thinking", thinking: "hm", signature: "c2ln" }, text("Hello there you")],
	}));
	const answer = await r.ask([system("PI SAYS"), user("/help @README.md")], { reasoning: "low" });
	assert.equal(answer.stopReason, "stop");
	assert.deepEqual(answer.content, [
		{ type: "thinking", thinking: "hm", thinkingSignature: "c2ln" },
		{ type: "text", text: "Hello there you" },
	]);
	assert.deepEqual(
		r.events.map(({ type }) => type),
		[
			"start",
			"thinking_start",
			"thinking_delta",
			"thinking_end",
			"text_start",
			"text_delta",
			"text_delta",
			"text_delta",
			"text_end",
			"done",
		],
	);
	const [body] = r.server.asked;
	assert.deepEqual(told(body), ["user: /help @README.md"]);
	assert.match(body.system.at(-1).text, /^PI SAYS\n/);
	assert.deepEqual(body.tools.map(({ name }: { name: string }) => name).sort(), ["bash", "read"]);
	assert.equal(body.max_tokens, 64_000);
	assert.deepEqual([body.thinking.type, body.thinking.budget_tokens], ["enabled", 4096]);
	assert.deepEqual(
		[
			answer.usage.input,
			answer.usage.cacheRead,
			answer.usage.cacheWrite,
			answer.usage.output,
			answer.usage.totalTokens,
		],
		[10, 100, 5, 42, 157],
	);
	assert.ok(Math.abs(answer.usage.cost.total - (10 + 100 * 0.1 + 5 * 1.25 + 42 * 5) / 1e6) < 1e-12);
});

it("hands calls to Pi, several at once, and goes on in the same Claude Code with what they gave", TIME, async () => {
	const long = "0123456789".repeat(40_000);
	const r = await make((_, nth) =>
		nth === 1
			? {
					blocks: [
						text("Looking."),
						call("toolu_1", "read", { path: "a" }),
						call("toolu_2", "bash", { path: "b" }),
					],
				}
			: nth === 2
				? { blocks: [call("toolu_3", "read", { path: "c" })] }
				: { blocks: [text("Done.")] },
	);
	const said = [system("PI"), user("Go")];
	const first = await r.ask(said);
	assert.equal(first.stopReason, "toolUse");
	assert.deepEqual(first.content.slice(1), [
		{ type: "toolCall", id: "toolu_1", name: "read", arguments: { path: "a" } },
		{ type: "toolCall", id: "toolu_2", name: "bash", arguments: { path: "b" } },
	]);
	const program = r.running();
	assert.equal(program.length, 1);
	said.push(
		first,
		result("toolu_1", [
			{ type: "text", text: long },
			{ type: "image", data: PNG, mimeType: "image/png" },
		]),
		result("toolu_2", "no such file", true),
	);
	const second = await r.ask(said);
	said.push(second, result("toolu_3", "c!"));
	const third = await r.ask(said);
	assert.equal(third.stopReason, "stop");
	assert.deepEqual(r.running(), program);
	const last = told(r.server.asked[2]);
	assert.equal(last[0], "user: Go");
	assert.equal(last[1], 'assistant: Looking. | read#toolu_1({"path":"a"}) | bash#toolu_2({"path":"b"})');
	assert.ok(last[2]?.includes(`toolu_1 -> ${long} + [image]`), "all of a long result, and its picture");
	assert.ok(last[2]?.includes("toolu_2! -> no such file"));
	assert.equal(last[4], "user: toolu_3 -> c!");
	// Each request is the one before and more: what Claude has in its cache it reads from there.
	assert.ok(cached(r.server.asked[1]).startsWith(cached(r.server.asked[0])));
	assert.ok(cached(r.server.asked[2]).startsWith(cached(r.server.asked[1])));
});

it("tells Claude what a person says while it works, with the results, and what Pi changed", TIME, async () => {
	const r = await make((_, nth) => (nth === 1 ? { blocks: [call("toolu_1", "read")] } : { blocks: [text("Yes.")] }));
	const said = [system("PI", [tool("read")]), user("Go")];
	said.push(await r.ask(said), result("toolu_1", "one"));
	said.push({
		role: "system",
		content: "",
		sections: { mood: "NOTE be brief" },
		toolsAdded: [tool("extra")],
		timestamp: 0,
	});
	said.push(
		user([
			{ type: "text", text: "Rather in French" },
			{ type: "image", data: PNG, mimeType: "image/png" },
		]),
	);
	said.push(await r.ask(said));
	const [, body] = r.server.asked;
	const all = JSON.stringify(body.messages);
	assert.ok(all.includes("Rather in French") && all.includes("NOTE be brief") && all.includes(PNG));
	assert.deepEqual(body.tools.map(({ name }: { name: string }) => name).sort(), ["extra", "read"]);
	said.push(user("And now?"));
	await r.ask(said);
	assert.equal(told(r.server.asked[2]).at(-1), "user: And now?");
	assert.ok(cached(r.server.asked[2]).startsWith(cached(body)));
	assert.equal(r.running().length, 1);
});

it("goes on after Pi started again, with all Claude had", TIME, async () => {
	const r = await make((_, nth) =>
		nth === 1
			? { blocks: [{ type: "thinking", thinking: "hm", signature: "c2ln" }, call("toolu_1", "read")] }
			: { blocks: [text(`Answer ${nth}.`)] },
	);
	const said = [system("PI"), user("Go")];
	said.push(await r.ask(said, { reasoning: "low" }), result("toolu_1", "one"));
	said.push(await r.ask(said, { reasoning: "low" }));
	await r.restart();
	said.push(user("More"));
	said.push(await r.ask(said, { reasoning: "low" }));
	assert.deepEqual(told(r.server.asked[2]), [
		"user: Go",
		"assistant: (hm) | read#toolu_1({})",
		"user: toolu_1 -> one",
		"assistant: Answer 2.",
		"user: More",
	]);
	assert.ok(cached(r.server.asked[2]).startsWith(cached(r.server.asked[1])));
	// And once more, from the session it went on with.
	await r.restart();
	said.push(user("Even more"));
	await r.ask(said, { reasoning: "low" });
	assert.ok(cached(r.server.asked[3]).startsWith(cached(r.server.asked[2])));
});

it("goes on after Pi started again while a call ran", TIME, async () => {
	const r = await make((_, nth) =>
		nth === 1 ? { blocks: [call("toolu_1", "read"), call("toolu_2", "read")] } : { blocks: [text("Fine.")] },
	);
	const said = [system("PI"), user("Go")];
	said.push(await r.ask(said));
	await r.restart();
	said.push(result("toolu_1", "one"), result("toolu_2", "two"));
	const answer = await r.ask(said);
	assert.equal(answer.stopReason, "stop");
	assert.deepEqual(told(r.server.asked[1]), [
		"user: Go",
		"assistant: read#toolu_1({}) | read#toolu_2({})",
		"user: toolu_1 -> one | toolu_2 -> two",
	]);
	said.push(answer, user("Next"));
	await r.ask(said);
	assert.ok(cached(r.server.asked[2]).startsWith(cached(r.server.asked[1])));
});

it("stops at once, leaves no program, and goes on from what stood before", TIME, async () => {
	const r = await make((_, nth) =>
		nth === 1
			? { blocks: [call("toolu_1", "read"), call("toolu_2", "read")] }
			: nth === 2
				? { blocks: [text("One two "), { type: "wait", ms: 30_000 }, text("three")] }
				: { blocks: [text("Other.")] },
	);
	const said = [system("PI"), user("Go")];
	said.push(await r.ask(said), result("toolu_1", "one"), result("toolu_2", "two"));
	const stop = new AbortController();
	let at = 0;
	const stopped = await r.ask(said, {
		signal: stop.signal,
		on: (event) => {
			if (event.type !== "text_delta" || event.delta !== "two ") return;
			at = Date.now();
			stop.abort();
		},
	});
	assert.ok(Date.now() - at < 500, `${Date.now() - at} ms`);
	assert.deepEqual([stopped.stopReason, stopped.content], ["aborted", [{ type: "text", text: "One two " }]]);
	said.push(stopped, user("Do something else"));
	await r.ask(said);
	const last = told(r.server.asked[2]);
	assert.equal(last.length, 3, last.join("\n"));
	assert.equal(last[2], "user: toolu_1 -> one | toolu_2 -> two | Do something else");
	assert.equal(r.running().length, 1);
});

it("tells of a call that was stopped, and what the person said then", TIME, async () => {
	const r = await make((_, nth) =>
		nth === 1 ? { blocks: [call("toolu_1", "read"), call("toolu_2", "read")] } : { blocks: [text("Fine.")] },
	);
	const said = [system("PI"), user("Go")];
	said.push(await r.ask(said), result("toolu_1", "one"), user("Stop that"));
	await r.ask(said);
	const all = told(r.server.asked[1]).join("\n");
	assert.match(all, /toolu_2! -> No result: the call was stopped\./);
	assert.ok(JSON.stringify(r.server.asked[1].messages).includes("Stop that"));
});

it("takes up a history Claude Code never saw: another model's, a compacted one, an edited one", TIME, async () => {
	const r = await make((_, nth) => ({ blocks: [text(`Answer ${nth}.`)] }));
	const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0 };
	const other: Message = {
		...{
			role: "assistant",
			api: "openai-responses",
			provider: "openai",
			model: "gpt",
			stopReason: "toolUse",
			timestamp: 0,
		},
		usage: { ...usage, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
		content: [
			{ type: "thinking", thinking: "theirs", thinkingSignature: "x" },
			{ type: "text", text: "Let me see." },
			{ type: "toolCall", id: "fc|1/2", name: "gone", arguments: { a: 1 } },
		],
	};
	const said: Message[] = [
		system("PI"),
		user("Go"),
		other,
		result("fc|1/2", [{ type: "image", data: PNG, mimeType: "image/png" }], true),
		user("So?"),
	];
	said.push(await r.ask(said));
	const [first] = r.server.asked;
	assert.deepEqual(
		told(first).map((line) => line.replace(/call_[\w-]+/g, "ID")),
		["user: Go", 'assistant: Let me see. | gone#ID({"a":1})', "user: ID -> The call failed. + [image] | So?"],
	);
	said.push(user("Go on"));
	said.push(await r.ask(said));
	// Pi compacted: a summary stands for the beginning.
	const short = [system("PI"), user("SUMMARY"), ...said.slice(-2), user("Next")];
	short.push(await r.ask(short));
	assert.deepEqual(told(r.server.asked[2]), ["user: SUMMARY | Go on", "assistant: Answer 2.", "user: Next"]);
	short.push(user("Again"));
	await r.ask(short);
	assert.ok(cached(r.server.asked[3]).startsWith(cached(r.server.asked[2])));
});

it("keeps two conversations with one beginning apart", TIME, async () => {
	const r = await make((_, nth) => ({ blocks: [text(`Answer ${nth}.`)] }));
	const said = [system("PI"), user("Go")];
	said.push(await r.ask(said), user("One"));
	const one = [...said, await r.ask(said)];
	await r.restart();
	const fork = [...one, user("Fork")];
	const main = [...one, user("Main")];
	const [forked, mained] = await Promise.all([r.ask(fork, { sessionId: "two" }), r.ask(main)]);
	await Promise.all([
		r.ask([...fork, forked, user("F2")], { sessionId: "two" }),
		r.ask([...main, mained, user("M2")]),
	]);
	for (const [body, mine, theirs] of [
		["F2", "Fork", "Main"],
		["M2", "Main", "Fork"],
	].map(([last, a, b]) => [r.server.asked.find((asked) => told(asked).at(-1) === `user: ${last}`), a, b])) {
		assert.ok(told(body).includes(`user: ${mine}`) && !told(body).includes(`user: ${theirs}`));
		assert.ok(cached(body).startsWith(cached(r.server.asked[1])), "with what both had in the cache");
	}
});

it("answers a request nothing follows without touching the conversation", TIME, async () => {
	const r = await make((_, nth) => ({ blocks: [text(`Answer ${nth}.`)] }));
	const said = [system("PI"), user("Go")];
	said.push(await r.ask(said));
	const programs = r.running();
	await r.ask([...said, user("Sum it up")], { cacheRetention: "none" });
	assert.deepEqual(r.running(), programs);
	// As Pi's titles are asked for: a line on its own, no tools.
	const title = await r.ask([user("Name this")], { cacheRetention: "none" });
	assert.equal(title.stopReason, "stop");
	assert.deepEqual([told(r.server.asked[2]), r.server.asked[2].tools ?? []], [["user: Name this"], []]);
	await r.ask([...said, user("More")]);
	assert.deepEqual(told(r.server.asked[3]), ["user: Go", "assistant: Answer 1.", "user: More"]);
	assert.deepEqual(r.running(), programs);
});

it("thinks as Pi's level says, and changes with it", TIME, async () => {
	const r = await make((_, nth) => ({ blocks: [text(`Answer ${nth}.`)] }));
	const said = [system("PI"), user("Go")];
	said.push(await r.ask(said, { model: SONNET, reasoning: "low" }), user("More"));
	said.push(await r.ask(said, { model: SONNET, reasoning: "xhigh" }), user("Less"));
	await r.ask(said);
	const how = r.server.asked.map(({ thinking, output_config }) => [
		thinking?.type,
		thinking?.display,
		output_config?.effort,
	]);
	assert.deepEqual(how.slice(0, 2), [
		["adaptive", "summarized", "low"],
		["adaptive", "summarized", "xhigh"],
	]);
	assert.equal(how[2]?.[0], "disabled");
	assert.deepEqual(told(r.server.asked[2]).length, 5);
});

it("says what went wrong in words, and lasting trouble so that Pi doesn't try again", TIME, async () => {
	const wrong = {
		long: failing(400, "invalid_request_error", "prompt is too long: 210000 tokens > 200000 maximum"),
		out: failing(401, "authentication_error", "invalid x-api-key"),
		busy: failing(529, "overloaded_error", "Overloaded"),
		cut: { blocks: [text("cut")], stop: "max_tokens" },
	};
	const r = await make(
		(body) => wrong[told(body).at(-1)?.slice(6) as keyof typeof wrong] ?? { blocks: [text("Fine.")] },
	);
	const ask = async (what: string) => r.ask([system("PI"), user(what)]);
	assert.match((await ask("long")).errorMessage ?? "", /prompt is too long/i);
	assert.match((await ask("out")).errorMessage ?? "", /claude auth login/);
	assert.match((await ask("busy")).errorMessage ?? "", /overloaded/i);
	assert.equal((await ask("cut")).stopReason, "length");
	assert.equal(r.server.asked.filter((body) => told(body).at(-1) === "user: cut").length, 1, "nothing asked on");
	assert.equal((await ask("fine")).stopReason, "stop");
	const missing = await r.ask([system("PI"), user("Hi")], { env: { CLAUDE_AGENT_PROGRAM: "/no/claude" } });
	assert.equal(missing.stopReason, "error");
	assert.notEqual(missing.errorMessage, "");
});

it("ends what has nothing to do, and leaves nothing when Pi ends", TIME, async () => {
	const r = await make(() => ({ blocks: [text("Hi.")] }), 300);
	await r.ask([system("PI"), user("Go")]);
	assert.equal(r.running().length, 1);
	await pause(900);
	assert.equal(r.running().length, 0);
	await r.ask([system("PI"), user("Other")], { model: HAIKU });
	await r.restart();
	await pause(300);
	assert.equal(r.running().length, 0);
});
