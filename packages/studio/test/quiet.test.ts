// Which rows of a chat take no room and which quiet lines are one: the rules alone, and what they lean on in Pi. How it
// looks on a page is in quiet-chat.test.ts and quiet-away.test.ts, and in the tests of the tasks and the automations.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";
import { DetailLevel } from "../detail.ts";
import { FULL, WORK } from "../quiet-rows.ts";
import { calmOf, leftOf, type RowSeen, runsOf } from "../quiet-rules.ts";

const LETTERS: Readonly<Record<string, Omit<RowSeen, "key">>> = {
	/** A quiet line, one that is read, one that stays. */
	L: { part: "message", line: "quiet" },
	O: { part: "message", line: "quiet", open: true },
	S: { part: "message", line: "stays" },
	/** A person's message; the agent's work, visited, a picture in it; its answer; a failure; a request of Pi's. */
	p: { part: "message" },
	w: { part: "work" },
	v: { part: "work", visited: true },
	/** Work a style hides for now, as before its sign has come. */
	h: { part: "work", hidden: true },
	i: { part: "work", keeps: true },
	a: { part: "work", keeps: true },
	f: { part: "other" },
	r: { part: "other" },
	/** The message of a turn that is quiet, one with a question in it, one that is quiet at every level. */
	T: { part: "message", turn: "quiet", line: "quiet" },
	Q: { part: "message", turn: "quiet", line: "quiet", keeps: true },
	A: { part: "message", turn: "always", line: "quiet", leads: true },
	/** A line that stays in sight, of a plugin's own. */
	F: { part: "other", line: "quiet", keeps: true },
	/** Nothing to see. */
	n: { part: "none" },
};
/** Rows by a letter each; any other letter is something else that is there. */
const rows = (letters: string): RowSeen[] =>
	[...letters].map((letter, at) => ({ key: String(at), ...(LETTERS[letter] ?? { part: "other" }) }));
const runs = (letters: string, ...shown: string[]) => {
	const seen = rows(letters);
	return runsOf(seen, calmOf(seen, { quiet: false, begins: false }), new Set(shown)).map((run) => [
		run.from,
		run.to,
		run.count,
		run.shown,
	]);
};
/** The rows as they are to see: those that take no room are dots. */
const seen = (letters: string, { quiet = true, begins = false } = {}) => {
	const all = rows(letters);
	const { away } = calmOf(all, { quiet, begins });
	return [...letters].map((letter, at) => (away.has(at) && !all[at]?.keeps ? "." : letter)).join("");
};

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
	assert.equal(seen("LxLOx"), ".x..x");
	assert.equal(seen("SxL"), "Sx.");
	assert.equal(seen("nLL"), "nLL");
	assert.equal(seen("SL"), "S.");
	assert.equal(seen("LxLOx", { quiet: false }), "LxLOx");
});

it("leaves what a session was begun with at its top", () => {
	assert.equal(seen("nLwaL", { begins: true }), "nLwa.");
	assert.equal(seen("nLwaL"), "n.wa.");
	assert.equal(seen("nTwaLa", { begins: true }), "n..a.a", "a quiet turn's message is none of that");
});

it("takes the room of a quiet turn up to the next message, but for what always stays", () => {
	assert.equal(seen("pwaTwwapwa"), "pwa...apwa");
	assert.equal(seen("paTwiwrfpw"), "pa..i.rfpw");
	assert.equal(seen("paTwTwpa"), "pa....pa");
	assert.equal(seen("paQwpa"), "paQ.pa", "a question in the message itself");
	assert.equal(seen("pwaTwwa", { quiet: false }), "pwaTwwa");
});

it("takes the room of work that a style hides for now too, as it may give it back", () => {
	const away = (letters: string) => [...calmOf(rows(letters), { quiet: true, begins: false }).away];
	assert.deepEqual(away("paTh"), [2, 3]);
	assert.deepEqual(away("pha"), []);
	// It is nothing to see all the same: the one line there is stays.
	assert.deepEqual(away("Lh"), []);
});

it("takes that of one that is quiet at every level also where the others aren't", () => {
	for (const quiet of [true, false]) {
		assert.equal(seen("pwaAwwpwa", { quiet }), "pwa...pwa");
		assert.equal(seen("paAwfFpa", { quiet }), "pa..fFpa", "a failure stays, and what a plugin says of it");
	}
});

it("shows a turn as it was where one of its rows is visited, and no other", () => {
	assert.equal(seen("paTwvwTwpa"), "paTwvw..pa");
	assert.equal(seen("paAvAwpa", { quiet: false }), "paAv..pa");
});

it("takes the end of a turn whose message isn't drawn for a quiet one's, unless it brought something", () => {
	assert.equal(seen("nwwTwpa"), "n....pa");
	assert.equal(seen("nwaTwpa"), "nwa..pa");
	assert.equal(seen("nwvTwpa"), "nwv..pa");
	assert.equal(seen("nwwpwa"), "nwwpwa");
	assert.equal(seen("nwwLwa"), "nww.wa");
});

it("leaves something to see where the list draws no more", () => {
	const left = (letters: string, { begins = false, stuck = true, were = false } = {}) => {
		const all = rows(letters);
		return leftOf(all, calmOf(all, { quiet: true, begins }), { begins, stuck, were });
	};
	assert.deepEqual(left("nwAwAw"), { earlier: 2, lines: [] }, "the way to what was said before");
	assert.deepEqual(left("nwAwa"), { earlier: 2, lines: [] });
	assert.deepEqual(left("nwAwAw", { begins: true }), { lines: [2, 4] }, "there is nothing before");
	assert.deepEqual(left("nwTwTw"), { lines: [2, 4] });
	assert.deepEqual(left("nwTwTwa"), { lines: [] });
	assert.deepEqual(left("nwTwTwa", { were: true }), { lines: [2, 4] }, "once so it stays");
	assert.deepEqual(left("nwTwTw", { stuck: false }), { lines: [] });
});

it("makes one line of quiet ones around a turn that isn't seen, and none with a question", () => {
	assert.deepEqual(runs("LAwLx"), [[0, 3, 2, false]]);
	assert.deepEqual(runs("LQL"), []);
	assert.deepEqual(runs("LFL"), []);
	assert.deepEqual(runs("TT"), [[0, 1, 2, false]]);
});

const pis = (path: string) =>
	readFile(
		new URL(`../../../node_modules/@earendil-works/pi-roam/plugins/transcript/${path}`, import.meta.url),
		"utf8",
	);

it("knows every row of Pi's by its key, and how many its list draws", async () => {
	const source = await pis("rows.ts");
	const keys = new Set([...source.matchAll(/`([a-z]+):\$\{/g)].map(([, key]) => `${key}:1`));
	for (const [, prefix] of source.matchAll(/afterKey\("([a-z]+)"/g)) keys.add(`${prefix}:1`);
	for (const [, prefix] of source.matchAll(/#results\(\s*`([a-z]+):/g)) keys.add(`${prefix}:1`);
	const work = [...keys].filter((key) => WORK.test(key)).sort();
	assert.deepEqual(work, ["a:1", "act:1", "c:1", "cmp:1", "m:1", "n:1", "r:1", "rn:1", "s:1", "th:1"]);
	// What is left is a message, somebody else's, a gap, a stop or a failure, and always stays; the rest name no row.
	const others = [...keys].filter((key) => !WORK.test(key)).sort();
	assert.deepEqual(others, ["e:1", "entry:1", "fail:1", "gap:1", "q:1", "rf:1", "run:1", "stop:1", "t:1", "w:1"]);
	const most = /const TRIM_PAST = (\d+);/.exec(await pis("list/plain-list.tsx"))?.[1];
	assert.ok(Number(most) > FULL && Number(most) - FULL <= 10, `${most}`);
});

it("reads the Detail level as Pi's transcript declares it", async () => {
	const declared = /preference<Detail>\("detail", (\{[\s\S]*?\})\);/
		.exec(await pis("detail.ts"))?.[1]
		?.replace(/\s+/g, " ");
	assert.equal(declared, "{ version: 1, schema: oneOf(1, 2, 3, 4), default: 2, }");
	assert.equal(DetailLevel.name, "pi.transcript.detail");
});
