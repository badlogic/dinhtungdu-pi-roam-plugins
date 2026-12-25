// What a suggestion is grounded in besides the talk: what the agent can do here, and where its thread stands.
import assert from "node:assert/strict";
import { it } from "node:test";
import { askedIn, quoted } from "../ask.ts";
import { abilities } from "../can.ts";

it("lists the groups of tools the agent can call, in their own words, without what sets them up", () => {
	const session = { name: "pi__sessions__session", description: "Sessions: make one,\n archive." };
	const other = { name: "a__b", description: `Long ${"x".repeat(500)}` };
	const archive = { name: "pi__sessions__session__archive" };
	const configure = { name: "pi__sessions__session__configure" };
	const own = { name: "a__b__go", namespace: other };
	const off = { name: "pi__sessions__session__make" };
	const lines = abilities({
		callable: [{ name: "bash" }, archive, configure, own],
		extensions: [{ tools: [{ name: "bash" }] }, { namespace: session, tools: [archive, configure, off, own] }],
	});
	assert.equal(lines[0], "Sessions: make one, archive. (archive)");
	assert.match(lines[1] ?? "", /^Long x+… \(go\)$/);
	assert.equal(lines.length, 2);
});

it("quotes both beside the conversation, and nothing where nothing is known", () => {
	const turns = [{ by: "agent", text: "Done." }] as const;
	const text = quoted(turns, { thread: ["It is a piece."], can: ["Sessions (archive)"] });
	assert.match(text, /<agent-can>\n- Sessions \(archive\)\n<\/agent-can>/);
	assert.match(text, /<thread>\n- It is a piece\.\n<\/thread>/);
	assert.doesNotMatch(quoted(turns), /agent-can|<thread>/);
});

it("puts what ends a finished thread first, and leaves it out while something is open", () => {
	const given = (open: unknown, close: unknown) =>
		askedIn(JSON.stringify({ open, close, replies: ["Test it"], key: null }))?.replies;
	assert.deepEqual(given([], "Archive this session"), ["Archive this session", "Test it"]);
	assert.deepEqual(given(["the footer"], "Archive this session"), ["Test it"]);
	assert.deepEqual(given(undefined, "Archive this session"), ["Test it"]);
	assert.deepEqual(given([], null), ["Test it"]);
});
