// What a block is and what a press says.
import assert from "node:assert/strict";
import { it } from "node:test";
import { createParser } from "@openuidev/lang-core";
import { openuiChatLibrary } from "@openuidev/react-ui/genui-lib";
import { EXAMPLES } from "../guide.ts";
import { PROMPT } from "../openui/prompt.ts";
import { kindOf, saidBy, webAddress } from "../source.ts";

it("tells a drawing from code, also while its first line is written", () => {
	assert.equal(kindOf("root = Card([a])\na = TextContent()", false), "drawing");
	assert.equal(kindOf("roo", true), "maybe");
	assert.equal(kindOf("", true), "maybe");
	assert.equal(kindOf("roo", false), "code");
	assert.equal(kindOf("root = 3", true), "code");
	assert.equal(kindOf("const root = Card()", false), "code");
});

it("says a press and its form in words", () => {
	assert.equal(saidBy("Go on", undefined), "Go on");
	assert.equal(
		saidBy("Build it", {
			"File format": { value: "PDF", componentType: "OptionCards" },
			Include: { value: ["Orders", "Refunds"], componentType: "Chips" },
			Extras: { value: { Notes: true, Totals: false }, componentType: "CheckBoxGroup" },
			"How many": { value: [3], componentType: "Slider" },
			Empty: { value: "", componentType: "Input" },
		}),
		"Build it\n\n- File format: PDF\n- Include: Orders, Refunds\n- Extras: Notes\n- How many: 3",
	);
});

it("opens the web's addresses alone", () => {
	assert.equal(webAddress("https://pi.dev/"), "https://pi.dev/");
	for (const url of ["javascript:alert(1)", "file:///etc/hosts", "nothing", 3])
		assert.equal(webAddress(url), undefined);
});

it("never asks the agent for made-up data", () => {
	assert.doesNotMatch(PROMPT, /plausible/);
	assert.match(PROMPT, /Never make up figures/);
});

it("shows the agent examples that can be drawn whole", () => {
	const parser = createParser(openuiChatLibrary.toJSONSchema(), openuiChatLibrary.root);
	for (const example of EXAMPLES) {
		const code = /```openui-lang\n([\s\S]*?)\n```/.exec(example)?.[1];
		assert.ok(code !== undefined, example);
		const { root, meta } = parser.parse(code);
		assert.ok(root !== null, example);
		assert.deepEqual([meta.errors, meta.unresolved, meta.orphaned], [[], [], []], example);
	}
});
