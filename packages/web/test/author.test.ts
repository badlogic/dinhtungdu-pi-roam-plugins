// Says when a new version of the author's package no longer fits: it is pinned to one, what is used of it is there under
// its name, and it answers in the shape `engine/author.ts` reads. After a new number run this file and `engine.test.ts`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { it } from "node:test";
import { type Core, withWords } from "../engine/author.ts";
import { SERVICES } from "../services.ts";

const here = createRequire(import.meta.url);
const read = (path: string) => readFileSync(path, "utf8");
const folder = here.resolve("pi-web-access/package.json").replace(/package\.json$/, "");

it("runs the very version it was made for", () => {
	const wanted = (JSON.parse(read(here.resolve("../package.json"))) as { dependencies: Record<string, string> })
		.dependencies["pi-web-access"];
	const found = JSON.parse(read(`${folder}package.json`)) as { version: string; scripts?: Record<string, string> };
	assert.match(wanted ?? "", /^\d+\.\d+\.\d+$/, "an exact number, no range");
	assert.equal(found.version, wanted);
	// Nothing of it runs as it is installed.
	for (const name of ["preinstall", "install", "postinstall"]) assert.equal(found.scripts?.[name], undefined, name);
});

it("has the ways in, the settings and the names of keys that are used", () => {
	assert.match(read(`${folder}web-tool-core.ts`), /export function createStandaloneWebToolCore\(\)/);
	assert.match(read(`${folder}source-check.ts`), /export function buildPassages\(/);
	const has = (file: string, ...words: string[]) => {
		const text = read(`${folder}${file}`);
		for (const word of words) assert.ok(text.includes(word), `${file}: ${word}`);
	};
	// Where it reads its settings from: a folder this plugin gives it.
	has("utils.ts", "process.env.PI_CODING_AGENT_DIR", '"web-search.json"');
	// Each switch that is set in `engine/run.ts`: one renamed would be on again without a word.
	has("retrieval-only.ts", "config.retrievalOnly");
	has("extract.ts", "fetchRouting", "allowRemoteHostedProviders");
	has("ssrf-protection.ts", "fetchContent", "userAgent");
	has("github-extract.ts", "githubClone", "enabled");
	has("youtube-extract.ts", "raw.youtube", "yt.enabled");
	has("video-extract.ts", "raw.video", "enabled");
	has("feature-config.ts", "image?.enabled");
	has("gemini-web-config.ts", "allowBrowserCookies");
	has("pdf-extract.ts", '"unpdf"', "maxSizeMB");
	for (const { engine, key } of Object.values(SERVICES))
		if (engine !== undefined && key !== undefined) has(`${engine}.ts`, `process.env.${key.name}`);
});

it("reads each page's words out of the text made of all of them", () => {
	const rows = [
		{ title: "One (two)", url: "https://a.example/", snippet: "" },
		{ title: "Bare", url: "https://b.example/", snippet: "" },
		{ title: "Own words", url: "https://c.example/", snippet: "Its own." },
	];
	const answer =
		"First.\n\nSecond line.\nSource: One (two) (https://a.example/)\nPublished: 2026-12-01\n\nSource: Bare (https://b.example/)\n\nElsewhere.\nSource: Own words (https://c.example/)";
	assert.deepEqual(
		withWords(rows, answer).map(({ text }) => text),
		["First.\n\nSecond line.\nPublished: 2026-12-01", "", "Its own."],
	);
	assert.deepEqual(
		withWords(rows, "").map(({ text }) => text),
		["", "", "Its own."],
	);
	const used: readonly (keyof Core)[] = ["webSearch", "fetchContent", "sourceCheck"];
	const core = read(`${folder}web-tool-core.ts`);
	for (const name of used) assert.match(core, new RegExp(`async ${name}\\(params, signal\\)`));
});
