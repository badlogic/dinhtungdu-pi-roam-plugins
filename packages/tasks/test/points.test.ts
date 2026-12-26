// What a piece keeps of its proof, and how that is said.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { PointSeen } from "../checks.ts";
import { found, outcomeOf, proofSays, toLookAt, untried } from "../points.ts";
import { added, changed, moved } from "../rules.ts";
import { isUntrue, news } from "../said.ts";

const shot = (path: string) => ({ path, width: 390, height: 844 });
const seen = (
	text: string,
	standing: PointSeen["standing"],
	...steps: Partial<PointSeen["steps"][number]>[]
): PointSeen => ({
	id: 1,
	text,
	standing,
	note: standing === "failed" ? "It went away" : standing === "unchecked" ? "It needs a real iPhone" : "",
	machine: "m",
	steps: steps.map((step) => ({
		did: "Pressed it",
		saw: "It is there",
		held: true,
		picture: null,
		film: "",
		read: "",
		before: null,
		...step,
	})),
});

it("keeps how each point was found, and what failed until it is seen to be true", () => {
	const before = found(
		[seen("A", "failed", { held: false, saw: "It went away" }), seen("B", "proven", { saw: "B stands there" })],
		[],
	);
	assert.deepEqual(
		before.map(({ standing, note }) => [standing, note]),
		[
			["failed", "It went away"],
			["proven", "B stands there"],
		],
	);
	// Half mended, and never tried again.
	assert.deepEqual(
		found([seen("A", "stale"), seen("B", "stale")], before).map(({ standing }) => standing),
		["failed", "untried"],
	);
	assert.deepEqual(
		found([seen("A", "proven", {}), seen("B", "unchecked")], before).map(({ standing }) => standing),
		["proven", "unchecked"],
	);
});

it("shows one picture of each point, what went wrong first, with the way there as a film", () => {
	const all = [
		seen("A", "proven", { picture: shot("a1"), film: "" }, { picture: shot("a2"), film: "a.mp4" }, {}),
		seen("B", "unchecked", { picture: shot("b") }),
		seen("C", "failed", { picture: shot("c1"), held: false }, { picture: shot("c2") }),
		seen("D", "proven", {
			picture: shot("d"),
			before: { saw: "", held: false, picture: shot("d0"), film: "", read: "" },
		}),
	];
	assert.deepEqual(
		toLookAt(all).map(({ nth, picture: { now, before, video } }) => [nth, now.path, before?.path, video]),
		[
			[2, "c1", undefined, ""],
			[0, "a2", undefined, "a.mp4"],
			[3, "d", "d0", ""],
		],
	);
	assert.equal(toLookAt(Array.from({ length: 9 }, () => all[0] as PointSeen)).length, 4);
});

it("says how it was found, never better than it is", () => {
	const points = found([seen("A", "proven", {}), seen("B", "unchecked")], []);
	const over = (points: ReturnType<typeof untried>) => ({ points, proof: "over" as const });
	assert.equal(outcomeOf(over(points)), "unchecked");
	assert.equal(outcomeOf(over(points.slice(0, 1))), "proven");
	assert.equal(outcomeOf(over([...points, ...untried(["C"])])), "unproven");
	assert.equal(outcomeOf(over([])), "unproven");
	assert.equal(outcomeOf({ points, proof: "" }), undefined);
	assert.match(proofSays(over([])), /^NOT PROVEN/);
	assert.match(proofSays(over(points)), /1 of 2 proven\.\n {2}- not checked: B \(It needs a real iPhone\)$/);
	const [piece] = added([], [{ title: "Pay", brief: "It." }], 0).tasks;
	const done = changed(moved([piece as NonNullable<typeof piece>], 1, "done", "I did it.", 1), 1, over(points));
	assert.match(news(done), /is done: I did it\.\n {2}Another agent tried it.*\n {2}- not checked: B/);
	const failed = found([seen("A", "failed", { held: false, saw: "It went away" })], []);
	const why = isUntrue(failed);
	assert.equal(why, "“A” isn't true: It went away");
	const stuck = changed(moved(done, 1, "needs", why, 2), 1, { ...over(failed), trouble: "failed" });
	const said = new Map([[1, "I can't find it."]]);
	assert.match(
		news(stuck, { said }),
		/says it is done, but isn't, and is not on the main branch[^\n]*\n {2}Its session says: I can't find it\./,
	);
});
