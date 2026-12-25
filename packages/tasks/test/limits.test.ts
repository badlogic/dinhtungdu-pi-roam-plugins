// With Limits on: a piece's commands have less time than a person's own, heavy runs take turns that nobody waits for inside a
// command, and a piece whose model says nothing is heard of. Limits is no part Tasks needs: other tests run without it.
import { tmpdir } from "node:os";
import { join } from "node:path";

const MACHINE = join(tmpdir(), `tasks-turns-${process.pid}.json`);
process.env.TASKS_MACHINE = MACHINE;
process.env.TASKS_GATHER_MS = "500";
process.env.LIMITS_PATIENCE_MS = "3000";
process.env.LIMITS_LOOK_MS = "300";

import assert from "node:assert/strict";
import { rm, writeFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { mute } from "../../limits/test/world.ts";
import { type World, world } from "./world.ts";

describe("a piece that can't hang", { concurrency: 3 }, () => {
	let on: World;
	let silent: string;
	before(async () => {
		// Room for one heavy run at a time.
		await writeFile(MACHINE, JSON.stringify([{ ago: 0, cores: 4, load: 1 }]));
		silent = await mute();
		on = await world(["limits", silent]);
	});
	after(async () => {
		await on?.close();
		await Promise.all([rm(MACHINE, { force: true }), rm(silent, { recursive: true, force: true })]);
	});

	it("has less time for a command than a person's own session", { timeout: 45_000 }, async () => {
		const shop = await on.project("Shop");
		const asked = ["bash", { command: "echo ran", timeout: 1_000 }] as const;
		const came = await on.leave("Prices", asked, ["bash", { command: "echo ran" }]);
		const [begun, own] = await shop.lead(["start", { pieces: [{ title: "Prices", brief: "It." }] }], asked);
		assert.notEqual(begun?.ok, undefined, begun?.no);
		assert.match(own?.ok?.output ?? "", /ran/);
		const [long, usual] = await came();
		assert.match(long?.no ?? "", /15 minutes here at most/);
		assert.match(usual?.ok?.output ?? "", /ran/);
	});

	it("hears at once that it has no turn, and never waits for one", { timeout: 45_000 }, async () => {
		const bakery = await on.project("Bakery");
		const first = await on.leave("Bread", [
			"bash",
			{ command: "echo began > ../bread; sleep 5; npm test --version" },
		]);
		await bakery.lead(["start", { pieces: [{ title: "Bread", brief: "It." }] }]);
		await on.eventually("its run", async () => (await bakery.tasks())[0]?.state === "working");
		await new Promise((resolve) => setTimeout(resolve, 2_500));
		const from = Date.now();
		const second = await on.leave(
			"Cake",
			["bash", { command: "npm test" }],
			["bash", { command: "lockf -k -t 1200 /tmp/pi-heavy.lock echo ran" }],
			["bash", { command: "echo node --test test/one.test.ts" }],
		);
		await bakery.lead(["start", { pieces: [{ title: "Cake", brief: "It." }] }]);
		const [refused, lock, light] = await second();
		assert.ok(Date.now() - from < 5_000);
		assert.match(refused?.no ?? JSON.stringify(refused?.ok), /runs a whole test set now, so this one didn't begin/);
		assert.match(lock?.no ?? "", /nobody waits for .*pi-heavy.lock any more/);
		assert.match(light?.ok?.output ?? "", /one.test/);
		await first();
		const again = await on.leave("Tea", ["bash", { command: "npm test --version" }]);
		await bakery.lead(["start", { pieces: [{ title: "Tea", brief: "It." }] }]);
		assert.match((await again())[0]?.ok?.output ?? "", /\d+\.\d+/);
	});

	it("is heard of when its model says nothing, twice", { timeout: 45_000 }, async () => {
		const kiosk = await on.project("Kiosk");
		await kiosk.lead(["start", { pieces: [{ title: "Papers", brief: "Be mute 2 times." }] }]);
		const piece = await kiosk.piece(1, "needs");
		assert.equal(piece.trouble, "failed");
		assert.match(piece.note, /model didn't answer, twice in a row, for 3 seconds/);
	});
});
