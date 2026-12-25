// A project's conversation with Studio on, without the lines of what Pi did there: only the sign while it works, and all
// of them where the person raised Pi's Detail level. In another session of the project they stand as ever. Without Studio
// they stand here too, and what the conversation is told is a grey line. Skipped without PI_ROAM_BROWSER_TESTS=1 and
// CHROMIUM_BIN; TASKS_SHOTS and TASKS_BESIDE as in browser.test.ts, but that Studio is on by itself.
process.env.TASKS_LOOK_MS = "3600000";

import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { DetailLevel } from "../../studio/detail.ts";
import { pluginsWith, stepIn, world } from "./world.ts";

const BESIDE = (process.env.TASKS_BESIDE ?? "studio").split(",").filter((name) => name !== "");
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
/** How many lines of work there are to see. */
const LINES = `[...document.querySelectorAll("[data-transcript-activity]")].filter((one) => one.closest("[data-row-key]").getBoundingClientRect().height > 0).length`;

it("shows no line of what Pi did in a project's conversation", { skip: BROWSER_SKIP, timeout: 60_000 }, async (t) => {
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
	const shot = async (name: string) => {
		if (process.env.TASKS_SHOTS === undefined) return;
		await new Promise((done) => setTimeout(done, 500));
		await browser.screenshot(join(process.env.TASKS_SHOTS, `steps-${name}${BESIDE.join("-")}.png`));
	};
	const detail = (value: 1 | 2 | 3) =>
		w.asOwner(async (ctx) => {
			const mine = await ctx.get(MyPreferences, { key: DetailLevel.name });
			await mine.set({ version: DetailLevel.version, value }, ctx);
		});
	try {
		const shop = await w.project("Shop", await w.model("Lead", [stepIn(w.top), "The cart is in order."]));
		const open = (at: string) => page.open(`/at/w/${at}?app=${CodingApp}`);
		await open(shop.conversation);
		const did = await w.leave("Shop", ["bash", { command: "sleep 3" }]);
		await w.say(shop.conversation, "How is the cart?");
		// The sign that it works.
		await browser.wait(`${LINES} === 1`);
		await shot("works");
		await did();
		await browser.wait(says("The cart is in order."));
		await browser.wait(`${LINES} === 0`);
		await shot("done");
		await detail(3);
		await browser.wait(`${LINES} === 1`);
		await detail(1);
		await browser.wait(`${LINES} === 0`);

		const own = await shop.own("Look at the cart");
		await w.leave("Look at the cart", ["bash", { command: "true" }]);
		await w.say(own, "Look at it");
		await w.idle(own);
		await open(own);
		await browser.wait(`${LINES} === 1`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

for (const [where, viewport] of [
	["phone", PHONE],
	["desktop", DESKTOP],
] as const)
	it(`is quiet lines of its own without Studio, on a ${where}`, { skip: BROWSER_SKIP, timeout: 60_000 }, async (t) => {
		const page = await openPage(
			{ plugins: pluginsWith([]), as: owner, viewport, colorScheme: where === "phone" ? "light" : "dark" },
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
			await w.leave("Add Apple Pay", ["finish", { note: "Done." }]);
			await shop.lead(["start", { pieces: [{ title: "Add Apple Pay", brief: "Over the card form." }] }]);
			await shop.piece(1, "done");
			await shop.entries("news", 1);
			await w.idle(shop.conversation);
			await page.open(`/at/w/${shop.conversation}?app=${CodingApp}`);
			await browser.wait(`document.querySelector("[data-tung-news]") !== null`);
			const line = await browser.evaluate<{ high: number; ground: string; words: string; steps: number }>(`(() => {
				const news = document.querySelector("[data-tung-news]");
				const bubble = news.closest("[data-transcript-drawn]").parentElement;
				return {
					high: news.closest("[data-transcript-user]").getBoundingClientRect().height,
					ground: getComputedStyle(bubble).backgroundColor,
					words: news.closest("[data-transcript-user]").innerText,
					steps: ${LINES},
				};
			})()`);
			assert.ok(line.high >= 14 && line.high <= 30, `${line.high} high`);
			assert.equal(line.ground, "rgba(0, 0, 0, 0)");
			assert.match(line.words, /^\s*“?Add Apple Pay”?[^\n]*$/, "no sender and no time of a message");
			assert.ok(line.steps >= 2, "what it did, as Pi draws it");
			assert.ok(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"));
			if (process.env.TASKS_SHOTS !== undefined)
				await browser.screenshot(join(process.env.TASKS_SHOTS, `plain-chat-${where}.png`));
			assert.deepEqual(browser.errors, []);
		} finally {
			await close();
		}
	});
