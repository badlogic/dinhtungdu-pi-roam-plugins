// What Replies hears of a session's copy, and that the copy of its contract here is as it declares it.
import assert from "node:assert/strict";
import { it } from "node:test";
import { ArchiveHolds as TheirHolds, SessionLines as Theirs } from "../../replies/contract.server.ts";
import { ArchiveHolds, leftBehind, SessionLines } from "../replies.ts";

it("tells Replies by the registry it declares", () => {
	assert.deepEqual([SessionLines, ArchiveHolds], [Theirs, TheirHolds]);
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const [ours, theirs]: [Theirs, SessionLines] = [{ lines: async () => [] }, { lines: async () => [] }];
	const _same: [SessionLines, Theirs] = [ours, theirs];
	const holds: TheirHolds = { holds: async () => true };
	const _held: TheirHolds = holds satisfies ArchiveHolds;
});

it("says whether work would be left behind", () => {
	assert.match(leftBehind({ dirty: 2, ahead: 1 }), /2 changed files .* 1 commits .* leave them behind/);
	assert.match(leftBehind({ dirty: 0, ahead: 0 }), /Nothing of its work is left/);
});
