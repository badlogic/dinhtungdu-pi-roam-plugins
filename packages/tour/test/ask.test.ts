import assert from "node:assert/strict";
import { it } from "node:test";
import { isTold, material, roomOf, shared } from "../ask.ts";
import { linesOf } from "../patch.ts";
import type { Change, Entry } from "../read.ts";

const entry = (path: string, more: Partial<Entry> = {}): Entry => ({
	path,
	status: "modified",
	additions: 1,
	deletions: 0,
	binary: false,
	count: 1,
	...more,
});
const change = (entries: readonly Entry[]): Change => ({
	root: "/shop",
	branch: "pay",
	base: "main",
	commits: ["Add Apple Pay"],
	range: { from: "a", to: "b" },
	at: 0,
	entries,
	cut: false,
});
const patch = (path: string, lines: number) =>
	`diff --git a/${path} b/${path}\nindex\n--- a/${path}\n+++ b/${path}\n@@ -1 +1,${lines} @@\n${Array.from({ length: lines }, (_, at) => `+line ${at} of it`).join("\n")}\n`;

it("sends a small change whole, without what a machine wrote", () => {
	const entries = [
		entry("a.ts"),
		entry("package-lock.json"),
		entry("p.png", { binary: true }),
		entry("gen/", { count: 200 }),
	];
	assert.deepEqual(entries.map(isTold), [true, false, false, false]);
	const text = material(change(entries), new Map(entries.map(({ path }) => [path, patch(path, 3)])), 10_000);
	for (const { path } of entries) assert.ok(text.includes(`\n${path} (`), `${path} is listed`);
	assert.match(text, /gen\/ \(new folder, 200 files\)/);
	assert.match(text, /- Add Apple Pay/);
	assert.match(text, /<patch path="a.ts">\n@@ -1 \+1,3 @@\n\+line 0 of it/);
	assert.equal(text.match(/<patch /g)?.length, 1);
});

it("cuts a large change to its room: short patches whole, long ones at a line, every file listed", () => {
	const entries = Array.from({ length: 30 }, (_, at) => entry(`src/part-${at}.ts`));
	const patches = new Map(entries.map(({ path }, at) => [path, patch(path, at < 10 ? 5 : 4_000)]));
	const text = material(change(entries), patches, 40_000);
	assert.ok(text.length <= 41_000, `${text.length} characters`);
	assert.ok(text.length > 30_000, `the room is used: ${text.length}`);
	for (const { path } of entries) assert.ok(text.includes(`${path} (modified`), path);
	assert.match(text, /<patch path="src\/part-3.ts">\n[^<]*line 4 of it\n<\/patch>/);
	assert.match(text, /<patch path="src\/part-20.ts">\n[^<]*\n\[\d+ more lines\]\n<\/patch>/);
});

it("stays in its room with more files than fit, and says how many aren't listed", () => {
	const entries = Array.from({ length: 3_000 }, (_, at) => entry(`src/some/long/folder/part-${at}.ts`));
	const text = material(change(entries), new Map(), 20_000);
	assert.ok(text.length < 20_500, `${text.length}`);
	assert.match(text, /\[\d+ more files, not listed\]/);
	assert.equal(roomOf(1_000_000), 240_000);
	assert.equal(roomOf(32_000), 57_600);
});

it("shares room out: what short ones leave goes to the long", () => {
	assert.deepEqual(shared([10, 100, 1_000], 300), [10, 100, 190]);
	assert.deepEqual(shared([], 5), []);
});

it("takes a patch apart into its lines", () => {
	const text =
		"diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1,2 +3,2 @@ function cart()\n same\n-old\n+new\n\\ No newline at end of file\n";
	assert.deepEqual(linesOf(text), [
		{ kind: "place", line: 3, text: "function cart()" },
		{ kind: "same", text: "same" },
		{ kind: "remove", text: "old" },
		{ kind: "add", text: "new" },
	]);
	assert.deepEqual(linesOf("diff --git a/x b/x\nsimilarity index 100%\n"), []);
});
