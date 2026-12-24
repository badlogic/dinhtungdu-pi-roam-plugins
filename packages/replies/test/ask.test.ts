// What the model is asked and what its answer gives, without a session.
import assert from "node:assert/strict";
import { it } from "node:test";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { QUOTED_MAX, quoted, REPLIES_MAX, repliesIn, type Turn } from "../ask.ts";
import { cheapest } from "../cheap.ts";

it("quotes the newest turns that fit, oldest first, and keeps the end of a long answer", () => {
	const turns: Turn[] = Array.from({ length: 60 }, (_, at) => ({
		by: at % 2 === 0 ? "user" : "agent",
		text: `turn ${at} ${"x".repeat(1_000)}`,
	}));
	turns.push({ by: "agent", text: `${"y".repeat(20_000)} Shall I commit it?` });
	const text = quoted(turns);
	assert.ok(text.length < QUOTED_MAX + 500);
	assert.ok(text.includes("Shall I commit it?"));
	assert.ok(!text.includes("turn 0 "));
	assert.ok(text.indexOf("turn 58 ") < text.indexOf("turn 59 "));
});

it("reads the list from an answer, fenced or not, and leaves out what is no reply", () => {
	const answer = `Here you go:
\`\`\`json
["Commit  it", "Commit it", "", "${"z".repeat(100)}", 3, null, "Test [phone] first"]
\`\`\``;
	assert.deepEqual(repliesIn(answer), ["Commit it", "Test [phone] first"]);
	assert.deepEqual(repliesIn("[]"), []);
	assert.equal(repliesIn("I can't say."), undefined);
	assert.equal(repliesIn(JSON.stringify(["a", "b", "c", "d", "e", "f"]))?.length, REPLIES_MAX);
});

it("picks the cheapest model with a price below the session's own", () => {
	const info = (model: string, input: number, output: number, contextWindow = 200_000) => ({
		model: ids.model(model),
		name: model,
		reasoning: true,
		contextWindow,
		cost: { input, output, cacheRead: 0, cacheWrite: 0 },
	});
	const offered = [
		info("opus", 4, 20),
		info("haiku", 0.1, 0.5),
		info("sonnet", 2, 10),
		info("free", 0, 0),
		info("tiny", 0.01, 0.01, 8_000),
	];
	assert.equal(cheapest(offered, "opus")?.model, "haiku");
	assert.equal(cheapest(offered, "haiku"), undefined);
	assert.equal(cheapest(offered, "gone"), undefined);
});
