import assert from "node:assert/strict";
import { it } from "node:test";
import { saidIn } from "../history.ts";

it("shows a call, its failed result and a failed answer, and leaves the system prompt out", () => {
	const call = saidIn({
		id: 4,
		kind: "pi.message",
		model: [
			{
				role: "assistant",
				content: [
					{ type: "text", text: "Let me look." },
					{ type: "toolCall", name: "bash", arguments: { command: "ls" } },
				],
			},
		],
	});
	assert.deepEqual(call, [{ entry: 4, kind: "assistant", text: 'Let me look.\n→ bash({"command":"ls"})' }]);
	const result = saidIn({
		id: 5,
		kind: "pi.message",
		model: [
			{ role: "toolResult", toolName: "bash", isError: true, content: [{ type: "text", text: "no such file" }] },
		],
	});
	assert.equal(result[0]?.text, "← bash [error]\nno such file");
	const failed = saidIn({
		id: 6,
		kind: "pi.message",
		model: [{ role: "assistant", content: [], stopReason: "error", errorMessage: "overloaded" }],
	});
	assert.equal(failed[0]?.text, "[error: overloaded]");
	assert.deepEqual(saidIn({ id: 1, kind: "pi.system", data: { big: "prompt" } }), []);
	assert.equal(
		saidIn({ id: 7, kind: "pi.compaction", data: { summary: "x".repeat(1000) } })[0]?.text.includes("more]"),
		true,
	);
});
