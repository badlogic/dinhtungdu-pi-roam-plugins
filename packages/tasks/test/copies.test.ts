import assert from "node:assert/strict";
import { it } from "node:test";
import { Checks as TheirChecks } from "../../checks/contract.server.ts";
import { Worktrees as Theirs } from "../../worktrees/contract.server.ts";
import { Checks } from "../checks.ts";
import { Worktrees } from "../worktrees.ts";

it("declares the worktrees' and the checks' contracts as they do", () => {
	assert.equal(JSON.stringify(Worktrees), JSON.stringify(Theirs));
	assert.equal(JSON.stringify(Checks), JSON.stringify(TheirChecks));
	assert.match(JSON.stringify(Checks), /"fingerprint":"[0-9a-f]+"/);
});
