// Whose messages wait, and what their order becomes.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { PersonId } from "@earendil-works/pi-roam/v1";
import { inputDraft } from "@earendil-works/pi-roam/v1/harness";
import { studioPlugin } from "../plugin.ts";
import { type Item, moved, ordered, waitingOf } from "../waiting-line.ts";

const ann = "ann" as PersonId;
const by = (person: string, name = person) =>
	inputDraft({ kind: "person", person: person as PersonId, name }, "Do it", []).entry;
const item = (id: number, person = "ann", mode: "steer" | "followUp" = "followUp"): Item => ({
	id,
	mode,
	entry: by(person),
});
const page: Item = {
	id: 7,
	mode: "followUp",
	entry: inputDraft({ kind: "person", person: ann, name: "Ann" }, "Pressed", [], { kind: "x.sent", data: {} }).entry,
};
const plugin: Item = {
	id: 8,
	mode: "followUp",
	entry: inputDraft({ kind: "plugin", plugin: studioPlugin.name, name: "X" }, "News", []).entry,
};
const ids = (items: readonly Item[]) => items.map(({ id }) => id);

it("shows a person what they queued themselves, and what a stopped agent didn't come to", () => {
	const items = [item(1), item(2, "ben"), page, plugin, item(3, "ann", "steer"), { id: 9, mode: "write" } as Item];
	assert.deepEqual(ids(waitingOf(items, ann, true)), [1]);
	assert.deepEqual(ids(waitingOf(items, ann, false)), [1, 3]);
});

it("puts a person's messages in order among themselves, and leaves everyone else's where they are", () => {
	const items = [item(1), item(2, "ben"), item(3), plugin, item(4)];
	assert.deepEqual(ids(ordered(items, [4, 1, 3], ann)), [4, 2, 1, 8, 3]);
	// One that is gone, another's, one named twice and one that came since.
	assert.deepEqual(ids(ordered(items, [3, 99, 2, 3, 1], ann)), [3, 2, 1, 8, 4]);
	assert.deepEqual(ids(ordered(items, [], ann)), [1, 2, 3, 8, 4]);
});

it("moves one to another place", () => {
	assert.deepEqual(moved([1, 2, 3], 3, 0), [3, 1, 2]);
	assert.deepEqual(moved([1, 2, 3], 1, 2), [2, 3, 1]);
	assert.deepEqual(moved([1, 2, 3], 2, 1), [1, 2, 3]);
});
