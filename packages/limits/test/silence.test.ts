// A model that doesn't answer and a tool that never returns, on a real server with little patience: neither holds a
// session up, and what waits for something known is left alone.
process.env.LIMITS_PATIENCE_MS = "3000";
process.env.LIMITS_LOOK_MS = "300";

import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { after, before, describe, it } from "node:test";
import { hanging, type LiveState, PATIENCE, signOf } from "../silence.ts";
import { pause, world } from "./world.ts";

const calling = (tool: string) =>
	`try { await tools.tung__mute__${tool}({}); } catch (error) { return "it said: " + error; }`;

describe("a run that gives no sign of life", { concurrency: 4 }, () => {
	let on: Awaited<ReturnType<typeof world>>;
	before(async () => {
		on = await world(tmpdir());
	});
	after(() => on?.close());

	it("is asked once more when the model doesn't answer", { timeout: 45_000 }, async () => {
		const session = await on.session("once", [], "mute 1");
		await on.until(session, /Done\./, 15_000);
		const all = await on.all(session);
		assert.match(all, /gave no sign of life for 3 seconds/);
		assert.match(all, /Done\./);
		assert.doesNotMatch(all, /gave-up/);
	});

	it("ends with words the second time, and goes on with the next message", { timeout: 45_000 }, async () => {
		const session = await on.session("twice", [], "mute 2");
		await on.until(session, /gave-up/, 20_000);
		await on.idle(session, 5_000);
		await on.say(session, "Are you there?");
		await on.until(session, /Done\./, 10_000);
	});

	it("goes on without a tool that never returns, and hears why", { timeout: 45_000 }, async () => {
		const session = await on.session("slow", [["codemode", { code: calling("slow") }]]);
		await on.until(session, /Done\./, 15_000);
		assert.match(await on.all(session), /tung__mute__slow showed no sign of life for 3 seconds and was ended/);
	});

	it(
		"goes on without one that doesn't listen either, by a worker of its own begun anew",
		{ timeout: 45_000 },
		async () => {
			const session = await on.session("deaf", [["codemode", { code: calling("hang") }]]);
			await on.until(session, /Done\./, 25_000);
			assert.match(await on.all(session), /it said: .*tung__mute__hang was aborted/);
		},
	);

	it("can be stopped though a tool doesn't listen", { timeout: 45_000 }, async () => {
		const session = await on.session("stopped", [["codemode", { code: calling("hang") }]]);
		await pause(1_000);
		void on.stop(session).catch(() => undefined);
		await on.idle(session, 20_000);
		assert.doesNotMatch(await on.all(session), /Done\./);
		await on.say(session, "Go on.");
		await on.until(session, /Done\./, 10_000);
	});

	it("is not taken for one while a command works, however quiet", { timeout: 45_000 }, async () => {
		const code = `return (await tools.bash({ command: "sleep 6; echo slept-well" })).output;`;
		const session = await on.session("quiet", [["codemode", { code }]]);
		await on.until(session, /Done\./, 20_000);
		const all = await on.all(session);
		assert.match(all, /slept-well/);
		assert.doesNotMatch(all, /no sign of life/);
	});
});

const run = { taskId: 1, inputs: [], turns: 0 };
const live = (more: object) => ({ run, ...more }) as unknown as LiveState;
const LONG = 24 * 60 * 60_000;
const tool = (more: object) => ({ callId: "a", taskId: 2, status: "running", ...more });

it("leaves alone what waits for a person, a moment or other agents", () => {
	assert.equal(hanging({}, LONG, PATIENCE), undefined);
	assert.equal(
		hanging(live({ generation: { attempt: 1, retry: { from: 0, at: 1, error: "" } } }), LONG, PATIENCE),
		undefined,
	);
	assert.equal(hanging(live({ tools: [tool({ name: "x", status: "sleeping" })] }), LONG, PATIENCE), undefined);
	assert.equal(hanging(live({ tools: [tool({ name: "pi__subagents__tools__spawn" })] }), LONG, PATIENCE), undefined);
	assert.equal(hanging(live({ tools: [tool({ name: "bash" })] }), LONG, PATIENCE), undefined);
});

it("ends the call that hangs, not the script around it, and a command whose limit did nothing", () => {
	const nested = live({
		tools: [tool({ name: "codemode" })],
		nestedTools: [tool({ callId: "a/1", taskId: 3, parentTaskId: 2, name: "slow__tool" })],
	});
	assert.deepEqual(hanging(nested, LONG, PATIENCE), { kind: "tool", task: 3, name: "slow__tool" });
	assert.equal(hanging(nested, PATIENCE.tool - 1, PATIENCE), undefined);
	const bash = live({ tools: [tool({ name: "bash" })] });
	assert.deepEqual(
		hanging(bash, 0, PATIENCE, () => true),
		{ kind: "tool", task: 2, name: "bash" },
	);
	assert.deepEqual(hanging(live({}), PATIENCE.model, PATIENCE), { kind: "model" });
});

it("takes every new word and every line of output for a sign", () => {
	const at = (text: string) => signOf(live({ generation: { attempt: 1, message: { content: text } } }));
	assert.notEqual(at("a"), at("ab"));
	const out = (output: string) => signOf(live({ tools: [tool({ name: "bash", output })] }));
	assert.notEqual(out("."), out(".."));
});
