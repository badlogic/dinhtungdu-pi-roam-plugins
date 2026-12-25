import assert from "node:assert/strict";
import { it } from "node:test";
import { NewsEntry as TheirNews, type News as Theirs } from "../../tasks/contract.ts";
import { tasksPlugin } from "../../tasks/plugin.ts";
import { type News, NewsEntry, TASKS } from "../contract.ts";

it("knows the news of a project's pieces by the name and the shape tung.tasks gives them", () => {
	assert.equal(TASKS, tasksPlugin.name);
	assert.equal(NewsEntry.kind, TheirNews.kind);
	const theirs: Theirs = { lines: [{ title: "Add Apple Pay", what: "needs" }] };
	// Held by the types: another word for how a piece stands doesn't pass the check.
	const ours: News = theirs;
	assert.equal(ours.lines[0]?.what, "needs");
});
