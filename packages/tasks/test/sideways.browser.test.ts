// The cards of pieces and the news of them are as wide as the chat on a phone, however long their names: nothing makes the
// chat scroll sideways. At Pi's own Detail level and with all shown. Skipped without PI_ROAM_BROWSER_TESTS=1 and
// CHROMIUM_BIN; TASKS_SHOTS and TASKS_BESIDE as in browser.test.ts, TASKS_WEBKIT=<folder of playwright-core> measures the
// same in WebKit.
process.env.TASKS_LOOK_MS = "3600000";

import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { BROWSER_SKIP, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { DetailLevel } from "../../studio/detail.ts";
import { pause, pluginsWith, world } from "./world.ts";

const BESIDE = (process.env.TASKS_BESIDE?.split(",") ?? []).filter((name) => name !== "");
const LONG = "Tasks: a conversation that runs its whole project by itself, without any noise";
/** How far each row's content reaches past the list, also where a plugin beside this one cuts it. */
const PAST = `(() => {
	const list = document.querySelector("[data-transcript-scroller]");
	const edge = list.getBoundingClientRect().right;
	return [...list.querySelectorAll("[data-tung-started] *, [data-tung-news] *")]
		.filter((one) => one.getBoundingClientRect().right > edge)
		.map((one) => one.className + " " + Math.round(one.getBoundingClientRect().right - edge));
})()`;

it(
	"keeps cards and news as wide as a phone, whatever they are called",
	{ skip: BROWSER_SKIP, timeout: 90_000 },
	async (t) => {
		const page = await openPage(
			{ plugins: pluginsWith(BESIDE), as: owner, viewport: PHONE, colorScheme: "light" },
			context,
		);
		const { browser, server } = page;
		const w = await world([], { server, owner: page.as });
		let closed: Promise<unknown> | undefined;
		const close = () => {
			closed ??= page.close(context).then(() => w.close());
			return closed;
		};
		t.signal.addEventListener("abort", () => void close());
		try {
			const shop = await w.project("Shop");
			await w.leave(LONG, ["finish", { note: "Done." }]);
			await shop.lead([
				"start",
				{
					pieces: [
						{ title: LONG, brief: "b" },
						{ title: `${LONG} at all`, brief: "b", wait: LONG },
					],
				},
			]);
			await shop.piece(1, "done");
			await w.idle(shop.conversation);
			await page.open(`/at/w/${shop.conversation}?app=${CodingApp}`);
			await browser.wait(`document.querySelectorAll("[data-tung-started] [data-tung-piece]").length === 2`);
			for (const value of [2, 3] as const) {
				await w.asOwner(async (ctx) => {
					const mine = await ctx.get(MyPreferences, { key: DetailLevel.name });
					await mine.set({ version: DetailLevel.version, value }, ctx);
				});
				for (const width of [320, 390, 420]) {
					await browser.size({ ...PHONE, width });
					await pause(400);
					assert.deepEqual(await browser.evaluate(PAST), [], `at ${width}, level ${value}`);
					if (process.env.TASKS_SHOTS !== undefined)
						await browser.screenshot(join(process.env.TASKS_SHOTS, `sideways-${width}-${value}.png`));
				}
			}
			assert.deepEqual(browser.errors, []);
			if (process.env.TASKS_WEBKIT === undefined) return;
			const { default: playwright } = await import(join(process.env.TASKS_WEBKIT, "index.js"));
			const webkit = await playwright.webkit.launch();
			try {
				const kept = await browser.evaluate("JSON.stringify({ ...localStorage })");
				const other = await webkit.newContext({
					bypassCSP: true,
					viewport: { width: 420, height: 850 },
					hasTouch: true,
					isMobile: true,
				});
				await other.addInitScript(
					`for (const [key, value] of Object.entries(${kept})) localStorage.setItem(key, value);`,
				);
				const tab = await other.newPage();
				await tab.goto(`${page.origin}/at/w/${shop.conversation}?app=${CodingApp}`);
				await tab.locator("[data-tung-started] [data-tung-piece]").nth(1).waitFor();
				assert.deepEqual(await tab.evaluate(PAST), [], "WebKit");
			} finally {
				await webkit.close();
			}
		} finally {
			await close();
		}
	},
);
