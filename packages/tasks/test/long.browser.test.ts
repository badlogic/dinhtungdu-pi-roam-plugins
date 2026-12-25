// A command that runs for a while says so, with Limits on: on the piece's card in the project's conversation and in the
// piece's own session, on a phone and on a desktop. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// TASKS_SHOTS=<folder> keeps screenshots, TASKS_BESIDE=studio has other plugins on.
process.env.TASKS_GATHER_MS = "500";

import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { sharp } from "./film.ts";
import { pluginsWith, world } from "./world.ts";

const BESIDE = (process.env.TASKS_BESIDE ?? "").split(",").filter((name) => name !== "");
const LINE = "[data-limits-long]";

describe("a command that runs for a while", { concurrency: 2 }, () => {
	for (const [name, viewport] of [
		["phone", { ...PHONE, width: 390 }],
		["desktop", DESKTOP],
	] as const)
		it(
			`says what it is about and since when, on a ${name}`,
			{ skip: BROWSER_SKIP, timeout: 45_000 },
			async ({ signal }) => {
				const page = await openPage(
					{
						plugins: pluginsWith(["limits", ...BESIDE]),
						as: owner,
						viewport,
						colorScheme: "light",
						leaveOut: ["onboarding"],
					},
					context,
				);
				const { browser, server } = page;
				let closed: Promise<void> | undefined;
				const close = () => {
					closed ??= page.close(context);
					return closed;
				};
				signal.addEventListener("abort", () => void close());
				const shot = async (what: string) => {
					if (process.env.TASKS_SHOTS === undefined) return;
					if (name === "phone") await sharp(browser);
					await new Promise((resolve) => setTimeout(resolve, 500));
					await browser.screenshot(join(process.env.TASKS_SHOTS, `long-${what}-${name}${BESIDE.join("-")}.png`));
				};
				try {
					const on = await world([], { server, owner: page.as });
					const shop = await on.project("Shop");
					await on.leave("Prices in euro", ["bash", { command: "sleep 30 # npm test", timeout: 40 }]);
					await shop.lead([
						"start",
						{ pieces: [{ title: "Prices in euro", brief: "Show every price in euro." }] },
					]);
					const piece = await on.eventually("its session", async () => {
						const [one] = await shop.tasks();
						return one?.state === "working" && one.session !== null ? one : undefined;
					});
					await page.open(`/at/w/${shop.conversation}?app=${CodingApp}`);
					const card = `document.querySelector('[data-tung-piece="${piece.id}"]')?.textContent ?? ""`;
					await browser.wait(`(${card}).includes("Working")`);
					// How long it takes ends where the words of a long command do: at the card's own room.
					const room = `(() => {
						const card = document.querySelector('[data-tung-piece="${piece.id}"] > *');
						const texts = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
						let last;
						while (texts.nextNode()) last = texts.currentNode;
						const range = document.createRange();
						range.selectNodeContents(last);
						return card.getBoundingClientRect().right - range.getBoundingClientRect().right;
					})()`;
					const ends = await browser.evaluate(room);
					assert.ok(Number(ends) <= 13, `${ends} at the end`);
					await shot("before");
					// Three minutes later, for the page alone.
					const later = "(() => { const now = Date.now; Date.now = () => now() + 190_000; })()";
					await browser.evaluate(later);
					await browser.wait(`(${card}).includes("Runs tests, 3 min")`);
					assert.equal(await browser.evaluate(`(${card}).includes("Working")`), false);
					await shot("card");
					await page.open(`/at/w/${piece.session}?app=${CodingApp}`);
					await browser.wait(`document.querySelector("[data-composer-field]") !== null`);
					assert.equal(await browser.evaluate(`document.querySelector("${LINE}") === null`), true);
					const field = `document.querySelector("[data-composer-field]").getBoundingClientRect()`;
					// With Studio the page glides in.
					for (let was = Number.NaN, tries = 0; tries < 20; tries++) {
						const now = Number(await browser.evaluate(`${field}.top`));
						if (now === was) break;
						was = now;
						await new Promise((resolve) => setTimeout(resolve, 200));
					}
					const top = await browser.evaluate(`${field}.top`);
					await browser.evaluate(later);
					await browser.wait(`document.querySelector("${LINE}")?.textContent === "Runs tests, 3 min"`);
					// It comes without moving anything, and stands right over the field.
					assert.ok(Math.abs(Number(await browser.evaluate(`${field}.top`)) - Number(top)) < 0.5);
					const over = await browser.evaluate(
						`${field}.top - document.querySelector("${LINE}").getBoundingClientRect().bottom`,
					);
					assert.ok(Number(over) >= 0 && Number(over) < 32, `${over} over the field`);
					const apart = await browser.evaluate(`(() => {
						const middle = (one) => { const { top, bottom } = one.getBoundingClientRect(); return (top + bottom) / 2; };
						const icon = document.querySelector("[data-coding-here] svg");
						return icon === null ? 0 : middle(document.querySelector("${LINE}")) - middle(icon);
					})()`);
					assert.ok(Math.abs(Number(apart)) <= 1, `${apart} from the icons' middle`);
					assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
					await shot("session");
					assert.deepEqual(browser.errors, []);
				} finally {
					await close();
				}
			},
		);
});
