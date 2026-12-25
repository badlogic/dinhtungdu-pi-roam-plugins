// When a session is due a title, what the model is asked and what its answer gives, without a session.
import assert from "node:assert/strict";
import { it } from "node:test";
import { nameFrom as pisNameFrom } from "../../../node_modules/@earendil-works/pi-roam/plugins/sessions/naming.ts";
import { isDue, nameFrom, quoted, RECENT_MAX, TITLE_MAX, titleIn } from "../title.ts";
import type { Turn } from "../turns.ts";

it("titles a session named by its first message, checks that title once, and leaves every other name", () => {
	const said = `Please  fix\nthe export ${"on Safari ".repeat(20)}`;
	const name = nameFrom(said);
	assert.ok(name.startsWith("Please fix the export") && name.length <= 100);
	assert.equal(isDue(name, said, null), true);
	assert.equal(isDue("Safari export", said, { title: "Safari export", checked: false }), true);
	assert.equal(isDue("Safari export", said, { title: "Safari export", checked: true }), false);
	assert.equal(isDue("My name", said, { title: "Safari export", checked: false }), false);
	assert.equal(isDue("My name", said, null), false);
	// A first message without words names nothing.
	assert.equal(isDue("", "", null), false);
	assert.equal(isDue("New session", "", null), false);
});

it("quotes the first message, the newest turns that fit and the current title", () => {
	const turns: Turn[] = Array.from({ length: 20 }, (_, at) => ({
		by: at % 2 === 0 ? "user" : "agent",
		text: `turn ${at} ${"x".repeat(900)}`,
	}));
	const text = quoted("The first words", turns, "Old title");
	assert.ok(text.length < RECENT_MAX + 500);
	assert.ok(text.includes("The first words"));
	assert.ok(text.includes("<current_title>Old title</current_title>"));
	assert.ok(!text.includes("turn 0 "));
	assert.ok(text.indexOf("turn 18 ") < text.indexOf("turn 19 "));
	assert.ok(!quoted("a", [], undefined).includes("current_title"));
});

it("reads a title from an answer, and none from a reply to the conversation", () => {
	assert.equal(titleIn('"Safari export bug."'), "Safari export bug");
	assert.equal(titleIn("Title: **Đổi tên phiên**\n"), "Đổi tên phiên");
	assert.equal(titleIn(" \n"), undefined);
	assert.equal(titleIn("x".repeat(TITLE_MAX + 1)), undefined);
});

it("knows the name Pi gives a session by its own rule", () => {
	const long = "x".repeat(99);
	for (const said of [
		"",
		" \n",
		"Fix  the\texport\u0007 now",
		`${long} yz`,
		`${long}😀 and on`,
		`${"wörter ".repeat(40)}`,
	])
		assert.equal(nameFrom(said), pisNameFrom(said), JSON.stringify(said));
});
