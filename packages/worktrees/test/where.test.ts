import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";
import { NodeExecutionEnv } from "@earendil-works/pi-durable/env/node";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ProgramError, run } from "../where.ts";

it("is the same file in every plugin that has it", async () => {
	const [worktrees, checks] = await Promise.all(
		["worktrees", "checks"].map((name) => readFile(new URL(`../../${name}/where.ts`, import.meta.url), "utf8")),
	);
	assert.equal(worktrees, checks);
});

it("gives a program as many seconds as it is told, and says so when they are over", async () => {
	const on = new NodeExecutionEnv({ cwd: "/" });
	const from = Date.now();
	await assert.rejects(run(on, ["sleep", "20"], { cwd: "/", timeout: 1, env: {} }, context), (error) => {
		assert.ok(error instanceof ProgramError);
		return error.message === "It took too long.";
	});
	assert.ok(Date.now() - from < 10_000);
});
