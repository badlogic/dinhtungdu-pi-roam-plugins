// The tour reads the change only while it is seen: a turn that ends with the chat in front of it is caught up with once
// it is back. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN.
import assert from "node:assert/strict";
import { appendFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { BROWSER_SKIP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { shop, TOUR } from "./shop.ts";
import { opened, shows, TAB, there } from "./world.ts";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const STALE = '[data-tung-tour-stale="1"]';

it(
	"reads nothing while the chat is in front of it, and what changed once it is back",
	{ skip: BROWSER_SKIP },
	async () => {
		const { folder, remove } = await shop();
		const script = [JSON.stringify(TOUR)];
		const world = await opened({ name: "seen", folder, script, viewport: PHONE, colorScheme: "dark" }).catch(
			async (error) => {
				await remove();
				throw error;
			},
		);
		const { browser } = world;
		try {
			await world.fromMenu();
			await browser.wait(shows("none"));
			await browser.click("[data-tung-tour-make]");
			await browser.wait(shows("overview"));
			await browser.back();
			// What it reads for the tour just made is through.
			await pause(2_000);
			await appendFile(join(folder, "src/cart/total.ts"), "// One more line.\n");
			await browser.type("[data-coding-session] [data-message]", "Is it all there?");
			await browser.click("[data-coding-session] [data-composer-send]");
			// The model says the same again: the turn is over with it.
			await browser.wait(there("[data-transcript-answer-foot]"));
			await pause(2_000);
			assert.equal(await browser.evaluate(shows("overview")), true, "it is still on the page");
			assert.equal(await browser.evaluate(there(STALE)), false, "nobody looks");
			await browser.evaluate(`${TAB}.click()`);
			await browser.wait(there(STALE));
			assert.deepEqual(browser.errors, []);
		} finally {
			await world.close();
			await remove();
		}
	},
);
