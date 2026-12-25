// Which quiet lines are one: the rules alone. How they fold and unfold on a page is in quiet-chat.test.ts.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";
import { DetailLevel } from "../detail.ts";
import { awayOf, type RowSeen, runsOf } from "../quiet-runs.ts";

/** Rows by a letter each: L a quiet line, O one that is read, n nothing to see, x anything else. */
const rows = (letters: string): RowSeen[] =>
	[...letters].map((letter, at) => ({
		key: String(at),
		kind: ({ L: "line", O: "line", n: "none" } as const)[letter] ?? "other",
		open: letter === "O",
	}));
const runs = (letters: string, ...shown: string[]) =>
	runsOf(rows(letters), new Set(shown)).map((run) => [run.from, run.to, run.count, run.shown]);

it("makes one line of two and more in a row, and of no single one", () => {
	assert.deepEqual(runs("xLxLLxLLL"), [
		[3, 4, 2, false],
		[6, 8, 3, false],
	]);
	assert.deepEqual(runs(""), []);
	assert.deepEqual(runs("LxL"), []);
});

it("looks through rows there is nothing to see of", () => {
	assert.deepEqual(runs("LnnLnx"), [[0, 3, 2, false]]);
});

it("folds nothing over one that is read", () => {
	assert.deepEqual(runs("OL"), []);
	assert.deepEqual(runs("OLL"), [[1, 2, 2, false]]);
	assert.deepEqual(runs("LLOLL"), [
		[0, 1, 2, false],
		[3, 4, 2, false],
	]);
});

it("keeps a run unfolded as more come to it, also with one read in it", () => {
	assert.deepEqual(runs("LLL", "0"), [[0, 2, 3, true]]);
	assert.deepEqual(runs("LOL", "2"), [[0, 2, 3, true]]);
});

it("takes the room of quiet lines but of one that stays, and of none where nothing else is there", () => {
	const away = (letters: string, ...stays: number[]) => [
		...awayOf(rows(letters).map((row, at) => ({ ...row, stays: stays.includes(at) }))),
	];
	assert.deepEqual(away("LxLOx"), [0, 2, 3]);
	assert.deepEqual(away("LxL", 0), [2]);
	assert.deepEqual(away("nLL"), []);
	assert.deepEqual(away("LL", 0), [1]);
});

it("reads the Detail level as Pi's transcript declares it", async () => {
	const pis = await readFile(
		new URL("../../../node_modules/@earendil-works/pi-roam/plugins/transcript/detail.ts", import.meta.url),
		"utf8",
	);
	const declared = /preference<Detail>\("detail", (\{[\s\S]*?\})\);/.exec(pis)?.[1]?.replace(/\s+/g, " ");
	assert.equal(declared, "{ version: 1, schema: oneOf(1, 2, 3, 4), default: 2, }");
	assert.equal(DetailLevel.name, "pi.transcript.detail");
});
