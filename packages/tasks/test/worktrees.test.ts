import assert from "node:assert/strict";
import { it } from "node:test";
import { Worktrees as Theirs } from "../../worktrees/contract.server.ts";
import { Worktrees } from "../worktrees.ts";

it("declares the worktrees' contract as they do", () => {
	assert.equal(JSON.stringify(Worktrees), JSON.stringify(Theirs));
	assert.match(JSON.stringify(Worktrees), /"fingerprint":"[0-9a-f]+"/);
});
