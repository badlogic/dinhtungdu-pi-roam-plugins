// Ten sessions side by side whose agents do nothing but what hangs, round after round: none of them is without a new step
// for longer than what they do may take. A round here; `LIMITS_RUN_MINUTES=60` goes on for an hour.
const PATIENCE = 10_000;
process.env.LIMITS_PATIENCE_MS = String(PATIENCE);
process.env.LIMITS_LOOK_MS = "500";

import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { pause, running, world } from "./world.ts";

const MINUTES = Number(process.env.LIMITS_RUN_MINUTES ?? 0);
const WORD = `limitsten${process.pid}x`;
/** What a command gets here (s), and what a step takes besides on a machine with much to do (ms). */
const LIMIT = 6;
const AROUND = 12_000;
/** The longest a step may take: a tool that hangs; one that doesn't listen, with its worker begun anew. */
const STEP = PATIENCE + AROUND;
const DEAF = 2 * PATIENCE + 2 * AROUND;

it("keeps ten sessions going that all do what hangs", { timeout: MINUTES * 60_000 + 150_000 }, async (t) => {
	const folder = await realpath(await mkdtemp(join(tmpdir(), WORD)));
	await writeFile(
		join(folder, "stays.test.mjs"),
		`import { it } from "node:test"; import { spawn } from "node:child_process"; import { createServer } from "node:http";
		it("passes", () => { createServer().listen(0); spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", "${WORD}-helper"], { detached: true }); });`,
	);
	const on = await world(folder);
	const node = `env -u NODE_TEST_CONTEXT ${JSON.stringify(process.execPath)}`;
	const bash = (command: string) => ["bash", { command, timeout: LIMIT }] as const;
	const tool = (name: string) =>
		[
			"codemode",
			{ code: `try { await tools.tung__mute__${name}({}); } catch (error) { return String(error); }` },
		] as const;
	const BAD = [
		bash(`${node} --test $PWD/stays.test.mjs`),
		bash(`find / -name ${WORD}-search 2>/dev/null; sleep 600`),
		bash(`(exec -a ${WORD}-holds sleep 9999) & wait`),
		bash(`f=${WORD}-input-$RANDOM; mkfifo $f && cat $f`),
		tool("slow"),
		// Slow, but at work: it comes to its end.
		bash("sleep 4; echo at-work"),
	];
	const rounds = Math.max(1, MINUTES * 2);
	try {
		const ten = await Promise.all(
			Array.from({ length: 10 }, async (_one, nth) => {
				const round = [...BAD.slice(nth % BAD.length), ...BAD.slice(0, nth % BAD.length)].slice(
					0,
					MINUTES > 0 ? 6 : 3,
				);
				// The last is deaf to its end once, and two have a model that says nothing at first.
				const calls = Array.from({ length: rounds }, (_each, at) => [
					...(nth === 9 && at === 0 ? [tool("hang")] : []),
					...round,
					"Round over.",
				]).flat();
				const words = nth === 7 || nth === 8 ? "Do it, mute 1." : "Do it.";
				return { nth, rounds: 1, longest: 0, session: await on.session(`Ten ${nth}`, calls, words) };
			}),
		);
		const until = Date.now() + MINUTES * 60_000;
		await Promise.all(
			ten.map(async (one) => {
				let [last, at] = ["", Date.now()];
				while (true) {
					const { state, newest } = await on.sign(one.session);
					if (newest !== last) [last, at] = [newest, Date.now()];
					const quiet = Date.now() - at;
					if (state !== "idle") one.longest = Math.max(one.longest, quiet);
					const most = one.nth === 9 ? DEAF : STEP;
					assert.ok(state === "idle" || quiet < most, `session ${one.nth} had no new step for ${quiet} ms`);
					if (state === "idle" && quiet > 1_000) {
						if (Date.now() >= until || one.rounds >= rounds) return;
						one.rounds++;
						await on.say(one.session, "Again.");
						at = Date.now();
					}
					await pause(250);
				}
			}),
		);
		for (const { nth, session } of ten) assert.match(await on.all(session), /Round over\./, `session ${nth}`);
		t.diagnostic(ten.map(({ nth, rounds, longest }) => `${nth}: ${rounds} rounds, ${longest} ms at most`).join("; "));
		assert.deepEqual(
			await running(WORD).then((all) =>
				all.filter((line) => !line.includes(" --test ") || line.includes("stays.test")),
			),
			[],
		);
	} finally {
		await on.close();
		await rm(folder, { recursive: true, force: true });
	}
});
