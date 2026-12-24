// What the model is asked, what its answer gives, and the arrow's geometry, without a page.
import assert from "node:assert/strict";
import { it } from "node:test";
import { pickedIn, quoted } from "../ask.ts";
import { arrowOf, startOf, tipAt } from "../pen.ts";

const actions = [
	{ label: "Commit it", place: "Suggested replies" },
	{ label: "Open the board", place: null },
];

it("offers each thing by its words and place, and finds the one named", () => {
	const text = quoted([{ by: "agent", text: `${"x".repeat(9_000)} Shall I commit it?` }], actions);
	assert.ok(text.length < 6_000 && text.includes("Shall I commit it?"));
	assert.ok(text.includes('- Commit it (in "Suggested replies")\n- Open the board\n'));
	assert.equal(pickedIn('```json\n{"press": "open  the board"}\n```', actions), 1);
	assert.equal(pickedIn('{"press": null}', actions), null);
	assert.equal(pickedIn('{"press": "Delete everything"}', actions), null);
	assert.equal(pickedIn("Commit it", actions), undefined);
});

it("points at the near edge, and never from too far or too near", () => {
	const pill = { left: 400, top: 700, right: 600, bottom: 724 };
	const tip = tipAt(pill, { x: 460, y: 640 }, 1280);
	assert.deepEqual(tip, { x: 494, y: 695 });
	assert.deepEqual(startOf(tip, pill, { x: 460, y: 640 }, 1280), { x: 460, y: 640 });
	const far = startOf(tip, pill, { x: 460, y: 100 }, 1280);
	assert.ok(Math.abs(Math.hypot(far.x - tip.x, far.y - tip.y) - 120) < 1);
	const near = startOf(tip, pill, { x: 480, y: 690 }, 1280);
	assert.ok(near.y < tip.y - 40);
	assert.equal(tipAt(pill, undefined, 1280).x, 395, "from the margin beside a row");
	assert.equal(tipAt({ ...pill, left: 12, right: 378 }, undefined, 390).y, 695, "from above on a phone");
	assert.ok(!/NaN/.test(JSON.stringify(arrowOf(tip, tip))));
});
