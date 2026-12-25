// What a drawn answer offers, without a session.
import assert from "node:assert/strict";
import { it } from "node:test";
import { offeredIn } from "../drawn.ts";

const drawn = (code: string) => `Here.\n\n\`\`\`openui-lang\n${code}\n\`\`\`\n\nAnd more.`;

it("reads the next steps an answer brings", () => {
	assert.deepEqual(offeredIn(drawn('root = Card([Ask(["Commit it", "Say \\"hi\\"", "Commit it"])])')), {
		steps: ["Commit it", 'Say "hi"'],
		asks: false,
	});
	assert.deepEqual(offeredIn(drawn('root = Card([next])\nnext = Ask(steps)\nsteps = ["One", "Two"]')), {
		steps: ["One", "Two"],
		asks: false,
	});
});

it("knows an answer that waits for the person", () => {
	assert.deepEqual(offeredIn(drawn('root = Card([Form("f", b)])')), { steps: [], asks: true });
	assert.deepEqual(offeredIn(drawn('root = Card([Choices(["A"], [c]), Ask(["Why?"])])')), {
		steps: ["Why?"],
		asks: true,
	});
	assert.deepEqual(offeredIn(drawn('root = Card([TextContent("A Form(s) and Ask([])")])')), {
		steps: [],
		asks: false,
	});
});

it("leaves an answer in words to the model", () => {
	assert.equal(offeredIn("Shall I commit it?\n\n```ts\nForm(1)\n```"), undefined);
});
