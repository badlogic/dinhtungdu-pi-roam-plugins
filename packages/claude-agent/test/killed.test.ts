// A session's worker that is killed has no moment to end what it started: something else does.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { anthropic, call } from "./anthropic.ts";
import { running } from "./rig.ts";

const WORKER = fileURLToPath(new URL("killed-worker.ts", import.meta.url));

it("leaves no Claude Code when its worker is killed, and has it ask nothing more", { timeout: 45_000 }, async () => {
	const top = realpathSync(mkdtempSync(join(tmpdir(), "claude-agent-killed-")));
	const server = await anthropic(() => ({ blocks: [call("toolu_1", "read")] }));
	const env = { ...process.env, ANTHROPIC_BASE_URL: server.url, ANTHROPIC_API_KEY: "made-up", CLAUDE_CONFIG_DIR: top };
	const args = ["--import", "@earendil-works/pi-roam/v1/testing/register", WORKER, top];
	const worker = spawn(process.execPath, args, { env, stdio: ["ignore", "pipe", "inherit"] });
	try {
		await new Promise<void>((resolve) => worker.stdout.once("data", () => resolve()));
		assert.equal(running(top).length, 1);
		worker.kill("SIGKILL");
		for (let tries = 0; tries < 20 && running(top).length > 0; tries++)
			await new Promise((resolve) => setTimeout(resolve, 100));
		assert.deepEqual(running(top), []);
		assert.equal(server.asked.length, 1);
	} finally {
		worker.kill("SIGKILL");
		server.close();
		rmSync(top, { recursive: true, force: true, maxRetries: 5 });
	}
});
