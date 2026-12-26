// Pi Roam itself, with a plugin of this repository, driven as any other project: the copy of the whole repository, its
// own sign-in link, its Settings on a phone and a desktop. It takes minutes on a busy machine, so only DRIVE_PI=1 runs it.
import assert from "node:assert/strict";
import { cp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { it } from "node:test";
import { planned, runsIn, SKIP } from "./by-hand.ts";

it(
	"starts Pi Roam with this plugin, signs in and finds its switches in Settings",
	{ skip: SKIP || (process.env.DRIVE_PI !== "1" && "only with DRIVE_PI=1"), timeout: 280_000 },
	async () => {
		const runs = await runsIn();
		try {
			const run = await runs.begin(
				resolve(import.meta.dirname, "../../.."),
				planned("web", {
					prepare: [`printf '{"plugins":{"sources":["%s/packages/drive"]}}' "$PWD" > {data}/pi.json`],
					run: ["node node_modules/@earendil-works/pi-roam/dist/pi-roam.js server --dir {data} --port {port}"],
				}),
				{ long: 280_000, idle: 200_000 },
			);
			const { ready, failed } = await run.said;
			assert.equal(failed, undefined);
			assert.equal(ready?.changed !== undefined, true);
			const [{ answer = "" } = {}] = (await run.use([{ look: "log" }])).steps;
			const link = /https?:\S+/.exec(answer)?.[0] ?? "";
			const { steps, screen } = await run.use([
				{ go: link },
				...(JSON.parse(process.env.DRIVE_STEPS ?? "[]") as []),
			]);
			console.log(
				steps
					.map(({ did, ok, why, took, under }) => `${did} ${ok} ${why} ${took} ${under.join(" | ").slice(0, 300)}`)
					.join("\n"),
				screen.join("\n"),
			);
			const alive = await run.alive();
			assert.equal((await run.stop()).over?.left, 0);
			await run.over;
			if (process.env.DRIVE_SHOTS !== undefined)
				await cp(run.kept, join(process.env.DRIVE_SHOTS, "pi"), { recursive: true });
			assert.deepEqual(await run.left(alive), []);
		} finally {
			await runs.gone();
		}
	},
);
