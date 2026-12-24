// What the model is asked and what its answer gives, without a session.
import assert from "node:assert/strict";
import { it } from "node:test";
import { QUOTED_MAX, quoted, REPLIES_MAX, repliesIn, type Turn } from "../ask.ts";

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
[{"label": "Commit  it", "message": "Commit it."}, {"label": "Commit it", "message": "Again."}, {"label": "", "message": "x"},
 {"label": "Long", "message": "${"z".repeat(700)}"}, {"label": 3, "message": "x"}, null, {"label": "Test [phone]", "message": "Test it."}]
\`\`\``;
	assert.deepEqual(repliesIn(answer), [
		{ label: "Commit it", message: "Commit it." },
		{ label: "Test [phone]", message: "Test it." },
	]);
	assert.deepEqual(repliesIn("[]"), []);
	assert.equal(repliesIn("I can't say."), undefined);
	const many = JSON.stringify(Array.from({ length: 9 }, (_, at) => ({ label: `L${at}`, message: `M${at}` })));
	assert.equal(repliesIn(many)?.length, REPLIES_MAX);
});
