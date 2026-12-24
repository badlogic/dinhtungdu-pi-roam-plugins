// The rules over the list of tabs, and which tab a page belongs to.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ThingId, ViewId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	activeTab,
	added,
	CHATS,
	clean,
	INBOX,
	keyOf,
	LIBRARY,
	letters,
	MAX,
	moved,
	PROJECTS,
	removed,
	replaced,
	START,
	type Tab,
	type Where,
} from "../model.ts";

const APPS = { coding: "coding", library: "library" };
const project: Tab = { kind: "place", workspace: "p1" as WorkspaceId };
const board: Tab = { kind: "thing", workspace: "p1" as WorkspaceId, thing: "b1" as ThingId };
const app: Tab = { kind: "app", app: "tutor" as ViewId };
const keys = (tabs: readonly Tab[]) => tabs.map(keyOf).join(" ");
const at = (where: Partial<Where>): Where => ({
	app: "coding",
	piece: undefined,
	path: ["pi"],
	place: undefined,
	thing: undefined,
	...where,
});
const active = (tabs: readonly Tab[], where: Partial<Where>, before?: Tab) => {
	const tab = activeTab(tabs, at(where), before && keyOf(before), APPS);
	return tab && keyOf(tab);
};

describe("the list", () => {
	it("adds before Library, never twice and never past five", () => {
		const five = added(START, project);
		assert.equal(keys(five), "chats inbox projects place:p1 library");
		assert.equal(keys(added(five, project)), keys(five));
		assert.equal(added(five, board).length, MAX);
	});
	it("keeps Chats and Library", () => {
		assert.equal(keys(removed(START, CHATS)), keys(START));
		assert.equal(keys(replaced(START, LIBRARY, board)), keys(START));
		assert.equal(keys(clean([INBOX, PROJECTS, project, board, app])), "inbox projects place:p1 chats library");
		assert.equal(keys(clean([])), "chats library");
	});
	it("replaces and moves", () => {
		assert.equal(keys(replaced(START, INBOX, board)), "chats thing:b1 projects library");
		assert.equal(keys(moved(START, LIBRARY, 0)), "library chats inbox projects");
		assert.equal(keys(moved(START, CHATS, 9)), "inbox projects library chats");
	});
	it("tells places apart by two letters", () => {
		assert.equal(letters("pi-roam-plugins"), "Pi");
		assert.equal(letters("hydrogen"), "Hy");
	});
});

describe("the tab a page belongs to", () => {
	const tabs = [CHATS, INBOX, project, board, LIBRARY];
	it("is the page itself, else the nearest place above it", () => {
		assert.equal(active(tabs, { path: ["pi", "p1"], place: "p1" }), "place:p1");
		assert.equal(active(tabs, { path: ["pi", "p1", "s1"], place: "s1" }), "place:p1");
		assert.equal(active(tabs, { path: ["pi", "p1"], thing: "b1" }), "thing:b1");
		assert.equal(active(tabs, { path: ["pi", "s2"], place: "s2" }), "chats");
	});
	it("is Inbox and Library at theirs", () => {
		assert.equal(active(tabs, { piece: "~inbox" }, CHATS), "inbox");
		assert.equal(active(tabs, { app: "library" }, CHATS), "library");
		assert.equal(active([CHATS, PROJECTS, LIBRARY], { app: "library", piece: "~projects" }), "projects");
	});
	it("stays where it was opened from", () => {
		assert.equal(active(tabs, { path: ["pi", "p1", "s1"], place: "s1" }, CHATS), "chats");
		assert.equal(active(START, { path: ["pi", "p1"], thing: "b1" }, LIBRARY), "library");
		assert.equal(active(START, { path: ["pi", "p1"], place: "p1" }, PROJECTS), "projects");
		assert.equal(active(tabs, { path: ["pi", "p1"], place: "p1" }, CHATS), "place:p1");
	});
	it("is an app's own, and none for an app that is no tab", () => {
		assert.equal(active([CHATS, app, LIBRARY], { app: "tutor", path: [] }), "app:tutor");
		assert.equal(active(START, { app: "home", path: [] }), undefined);
	});
});
