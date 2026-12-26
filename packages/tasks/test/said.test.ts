import assert from "node:assert/strict";
import { it } from "node:test";
import { added, moved, told, without } from "../rules.ts";
import { begun, leading, NUDGE, standing, taken } from "../said.ts";

const TRUSTED = { on: true, works: true, why: [] };

const pieces = (count: number) =>
	added(
		[],
		Array.from({ length: count }, (_, at) => ({ title: `T${at + 1}`, brief: "b" })),
		0,
		"proposed",
	).tasks;

it("tells the conversation how the work stands, whoever changed it", () => {
	const settings = { lands: true, asks: true, rules: "Never on Fridays.", archives: true };
	const started = without(moved(moved(pieces(3), 1, "working", "", 1), 3, "stopped", "", 2), 2);
	const told = leading("Shop", settings, started, TRUSTED);
	assert.match(told, /- 1\. T1: working/);
	assert.match(told, /- 3\. T3: stopped by the person/);
	assert.doesNotMatch(told, /T2/);
	assert.match(told, /Never on Fridays/);
	assert.match(leading("Shop", settings, [], TRUSTED), /No work is going on now/);
});

it("names the newest of those done and counts the rest, so it stays short over the months", () => {
	const all = pieces(9).reduce((now, { id }) => moved(now, id, "done", "", id), pieces(9));
	const lines = standing(all).split("\n").slice(1);
	assert.deepEqual(lines, [
		"- 9. T9: done",
		"- 8. T8: done",
		"- 7. T7: done",
		"- 6. T6: done",
		"- 5. T5: done",
		"- and 4 more done before",
	]);
});

it("tells a new piece and one gone on with the same way to end, and keeps the project's rules in both", () => {
	const settings = { lands: true, asks: true, rules: "Never on Fridays.", archives: true };
	const both = [
		begun({ title: "Pay", brief: "Apple Pay.", said: [], points: [] }, { copy: true, settings, proves: false }),
		taken("Finish it.", { copy: true, settings, proves: false }),
	];
	for (const text of both) {
		assert.match(text, /finish\(\{ note, pictures \}\)/);
		assert.match(text, /Never on Fridays/);
	}
	assert.match(both[0] ?? "", /^Pay\n\nApple Pay\./);
	assert.match(both[1] ?? "", /^Finish it\./);
});

it("asks for no pictures of a piece that another agent proves, and says what done means", () => {
	const settings = { lands: true, asks: true, rules: "", archives: true };
	const [piece] = added([], [{ title: "Pay", brief: "It.", points: ["One can pay", " One  can pay "] }], 0).tasks;
	const how = { copy: true, settings, proves: true };
	const text = begun(piece as NonNullable<typeof piece>, how);
	assert.match(text, /It is done when all of this is true:\n- One can pay\n\n/);
	assert.match(text, /another agent then tries it/);
	assert.doesNotMatch(text, /pictures \}\)|twice the pixels/);
	assert.match(begun(piece as NonNullable<typeof piece>, { ...how, proves: false }), /twice the pixels/);
	assert.ok(
		text.length < begun(piece as NonNullable<typeof piece>, { ...how, proves: false }).length,
		"and is shorter",
	);
	assert.match(leading("Shop", settings, [], TRUSTED, [], true), /not by the piece's note/);
	assert.doesNotMatch(leading("Shop", settings, [], TRUSTED), /not by the piece's note/);
});

it("gives a piece what was said about it before it began, in order and by whom, and leaves it as it stood", () => {
	const settings = { lands: true, asks: true, rules: "", archives: true };
	const after = told(told(pieces(1), 1, { text: "In euro.", by: "Ann" }), 1, { text: "Keep it short.", by: "" });
	assert.equal(after[0]?.state, "proposed");
	const text = begun(after[0] as (typeof after)[number], { copy: true, settings, proves: false });
	const [brief, ann, project] = ["b", "- Ann: In euro.", "- The project's conversation: Keep it short."].map((one) =>
		text.indexOf(one),
	);
	assert.ok((brief ?? -1) >= 0 && (brief ?? 0) < (ann ?? -1) && (ann ?? 0) < (project ?? -1), text);
	assert.throws(
		() => Array.from({ length: 60 }).reduce<typeof after>((now) => told(now, 1, { text: "x", by: "" }), after),
		/messages waiting/,
	);
});

it("tells the conversation what it may do while it is trusted, and what keeps it from it otherwise", () => {
	const settings = { lands: true, asks: true, rules: "", archives: true };
	const trusted = leading("Shop", settings, [], TRUSTED);
	assert.match(trusted, /You manage this project's sessions/);
	assert.doesNotMatch(trusted, /once they agree/);
	const off = leading("Shop", settings, [], { on: false, works: false, why: [] });
	assert.match(off, /a person turned that off/);
	assert.match(off, /once they agree/);
	assert.doesNotMatch(off, /You manage this project's sessions without/);
	assert.match(
		leading("Shop", settings, [], { on: true, works: false, why: ["Bo"] }),
		/Bo can write here without being Admin/,
	);
});

it("names the tools as Pi installs them", () => {
	const settings = { lands: true, asks: false, rules: "", archives: true };
	const told = `${leading("Shop", settings, [], TRUSTED)}\n${NUDGE}`;
	const named = [...new Set([...told.matchAll(/tools\.(\w+)/g)].map(([, name]) => name))].sort();
	const work = [
		"decide",
		"finish",
		"look",
		"need",
		"read",
		"sessions",
		"set",
		"show",
		"start",
		"take",
		"tell",
		"wake",
	];
	assert.deepEqual(
		named,
		["pi__things__workspace__ask_elevation", "read", ...work.map((verb) => `tung__tasks__list__${verb}`)].sort(),
	);
});
