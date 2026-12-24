// The learner's answer as the note holds it.
import assert from "node:assert/strict";
import { it } from "node:test";
import { answerUnder } from "../note-text.ts";

const Q = "Why put a **queue** between them?";
const note = (under: string, after = "") =>
	`# System design\n\nMy words.\n\n> [!question] Why put a **queue**\n> between them?\n${under}${after}`;

it("reads what stands under the question, however it is quoted or wrapped", () => {
	assert.equal(answerUnder(note(""), Q), "");
	assert.equal(answerUnder(note("\n"), Q), "");
	assert.equal(
		answerUnder(note("\nSo a slow one\ndoesn't block.\n\n- Retry too\n"), Q),
		"So a slow one\ndoesn't block.\n\n- Retry too",
	);
	assert.equal(answerUnder(note("Right under it"), "why put a queue between them?"), "Right under it");
	assert.equal(answerUnder(note("\nVì nó chậm.\r\n"), Q), "Vì nó chậm.");
});

it("ends at a heading, a rule or the next callout, not at a plain quote or list", () => {
	for (const end of ["## Next\nx", "---\nx", "> [!question] And then?\nx"])
		assert.equal(answerUnder(note("\nMine\n\n", end), Q), "Mine", end);
	assert.equal(answerUnder(note("\nMine\n> as he said\n- a\n"), Q), "Mine\n> as he said\n- a");
});

it("knows a question that isn't there", () => {
	assert.equal(answerUnder("Why put a queue between them?\nplain text", Q), undefined);
	assert.equal(answerUnder(note("x"), "Something else?"), undefined);
	assert.equal(answerUnder(note("x"), ""), undefined);
});
