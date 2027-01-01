// Commands that would never end, on a real server: each ends at its limit, or at a Stop, and nothing of it is left.
process.env.LIMITS_LEFT_MS = "500";

import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pause, running, world } from "./world.ts";

/** In every line of what is started here, to find it by. */
const WORD = `limits${process.pid}x`;
const LIMIT = 4;
/** What a turn takes besides the command, on a busy machine (ms). */
const AROUND = 12_000;

describe("a command without an end", { concurrency: 4 }, () => {
	let folder: string;
	let on: Awaited<ReturnType<typeof world>>;
	before(async () => {
		folder = await realpath(await mkdtemp(join(tmpdir(), WORD)));
		// Passes, and its server and its helper, in a group of its own, stay.
		await writeFile(
			join(folder, "stays.test.mjs"),
			`import { it } from "node:test"; import { spawn } from "node:child_process"; import { createServer } from "node:http";
			it("passes", () => { createServer().listen(0); spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", "${WORD}-" + (process.env.HELPER ?? "stays-helper")], { detached: true }); });`,
		);
		on = await world(folder);
	});
	after(async () => {
		await on?.close();
		await rm(folder, { recursive: true, force: true });
	});

	const node = `env -u NODE_TEST_CONTEXT ${JSON.stringify(process.execPath)}`;
	const BAD = {
		"a test whose server stays up": `${node} --test ${"$PWD"}/stays.test.mjs`,
		"a search of the whole disk": `find / -name ${WORD}-search -o -name never 2>/dev/null; sleep 600`,
		"a sleeper that holds the output open": `(exec -a ${WORD}-holds sleep 9999) & wait`,
		"one that waits for input": `mkfifo ${WORD}-input && cat ${WORD}-input`,
	};
	for (const [what, command] of Object.entries(BAD))
		it(`${what} ends at its limit, with all it started`, { timeout: 45_000 }, async () => {
			const session = await on.session(what, [["bash", { command, timeout: LIMIT }]]);
			const took = await on.idle(session, LIMIT * 1_000 + AROUND);
			assert.ok(took >= LIMIT * 1_000 - 500, `it ran for ${took} ms`);
			const all = await on.all(session);
			assert.match(all, /Ended at its limit of 4 seconds/);
			assert.match(all, /Done\./);
			const word = what.includes("test")
				? "stays-helper"
				: what.includes("search")
					? "search"
					: what.includes("input")
						? "input"
						: "holds";
			assert.deepEqual(await running(`${WORD}-${word}`), []);
		});

	it("in a script ends too", { timeout: 45_000 }, async () => {
		const code = `try { await tools.bash({ command: "exec -a ${WORD}-script sleep 9999", timeout: ${LIMIT} }); } catch (error) { return "it said: " + error; }`;
		const session = await on.session("script", [["codemode", { code }]]);
		await on.idle(session, LIMIT * 1_000 + AROUND);
		assert.match(await on.all(session), /it said: .*timed out after 4 seconds/);
		assert.deepEqual(await running(`${WORD}-script`), []);
	});

	it("parked by a gate and woken is the same call, and runs", { timeout: 45_000 }, async () => {
		const session = await on.session("gated", [["bash", { command: "echo gated-$((40 + 2))" }]]);
		await on.idle(session, AROUND);
		const all = await on.all(session);
		assert.doesNotMatch(all, /changed after|came before/);
		assert.match(all, /gated-42/);
	});

	it("asked for longer than it may is refused, and says where it belongs", { timeout: 45_000 }, async () => {
		const session = await on.session("long", [["bash", { command: "echo ran-anyhow", timeout: 86_400 }]]);
		await on.idle(session, AROUND);
		assert.match(await on.all(session), /at most, and this one asks for 1440 minutes.*Pi's terminals/);
	});

	it("without a word of a limit has one, and a word to its agent reaches it after", { timeout: 45_000 }, async () => {
		const session = await on.session("none", [["bash", { command: `${node} -e 'setTimeout(() => {}, 3000)'` }]]);
		await pause(1_500);
		await on.say(session, "Prices in euro, please.");
		await on.idle(session, 3_000 + AROUND);
		assert.match(await on.all(session), /Prices in euro/);
	});

	it("is gone at once when someone presses Stop", { timeout: 45_000 }, async () => {
		const command = `HELPER=stop-helper ${node} --test $PWD/stays.test.mjs; echo ${WORD}-stop`;
		const session = await on.session("stop", [["bash", { command, timeout: 600 }]]);
		const from = Date.now();
		while ((await running(`${WORD}-stop`)).length === 0 && Date.now() - from < 10_000) await pause(50);
		while ((await running(`${WORD}-stop-helper`)).length === 0 && Date.now() - from < 10_000) await pause(50);
		await pause(1_500);
		assert.equal((await running(`${WORD}-stop`)).length > 0, true);
		const pressed = Date.now();
		await on.stop(session);
		await on.idle(session, 5_000);
		assert.ok(Date.now() - pressed < 5_000);
		assert.deepEqual(await running(`${WORD}-stop`), []);
		assert.deepEqual(await running(`${WORD}-stop-helper`), []);
	});

	it("that ends by itself leaves no browser of a test that is gone", { timeout: 45_000 }, async () => {
		await writeFile(
			join(folder, "browses.mjs"),
			`import { spawn } from "node:child_process";
			spawn("sleep", ["9997"], { argv0: "${WORD}-headless", detached: true, stdio: "ignore" }).unref(); setTimeout(() => process.exit(), 2500);`,
		);
		const session = await on.session("browser", [["bash", { command: `${node} browses.mjs; echo over` }]]);
		await on.until(session, /Done\./, AROUND);
		for (let tries = 0; tries < 40 && (await running(`${WORD}-headless`)).length > 0; tries++) await pause(50);
		assert.deepEqual(await running(`${WORD}-headless`), []);
	});

	it("that ends by itself leaves what it began in the background", { timeout: 45_000 }, async () => {
		const command = `(exec -a ${WORD}-server sleep 9998) > /dev/null 2>&1 & echo began`;
		const session = await on.session("background", [["bash", { command }]]);
		await on.idle(session, AROUND);
		const left = await running(`${WORD}-server`);
		assert.equal(left.length, 1);
		process.kill(Number(left[0]?.trim().split(" ")[0]));
	});
});
