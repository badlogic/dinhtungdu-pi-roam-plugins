// What a finger does on a phone. In a file of its own, so in a browser of its own: a page that isn't the one in front
// leaves a finger's moves unanswered, and the other tests share one browser.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { StudioHome } from "../plugin.ts";
import { app, isHome, open, shows, TUTOR } from "./pi.ts";

it("goes anywhere from a phone's foot", { skip: BROWSER_SKIP }, async () => {
	const { page, made, say } = await open(PHONE);
	const { browser } = page;
	const docked = (id: string) => `[data-studio-docked="${id}"]`;
	const middle = (at: string) =>
		browser.evaluate<{ x: number; y: number }>(
			`(() => { const r = document.querySelector('${at}').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`,
		);
	const touch = (type: "touchStart" | "touchMove" | "touchEnd", at?: { x: number; y: number }) =>
		browser.call("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [at] });
	const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
	const held = () =>
		browser.evaluate<string | null>(`document.querySelector("[data-studio-held]")?.textContent ?? null`);
	/** The dock ends the window and the page ends on it. */
	const stands = async (where: string) => {
		const [page, top, bottom, window] = await browser.evaluate<number[]>(
			`(() => { const d = document.querySelector("[data-studio-dock]").getBoundingClientRect(); return [document.querySelector("[data-frame] > main").getBoundingClientRect().bottom, d.top, d.bottom, innerHeight]; })()`,
		);
		assert.deepEqual([page, bottom], [top, window], where);
	};
	try {
		await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("merchant id")`);
		await stands("a session");
		await browser.wait(`document.querySelector('${docked(made.quiet)}') !== null`);
		// Another app's stay in that app, here too.
		assert.equal(await browser.evaluate(`document.querySelector('${docked(made.lesson)}') === null`), true);

		// Any other session, and Home, in one press.
		await browser.click(docked(made.quiet));
		await shows(page, made.quiet);
		await browser.wait(`document.querySelector('${docked(made.quiet)}').getAttribute("aria-current") === "page"`);
		await browser.click(app(StudioHome));
		await isHome(page);
		await stands("Home");
		for (const to of [app(TUTOR), '[data-studio-global="settings"]']) {
			await browser.click("[data-studio-apps]");
			await browser.wait(`document.querySelector('${to}') !== null`);
			await pause(300);
			await browser.click(to);
			await pause(900);
			await stands(to);
		}

		// Held, it says its name; the finger goes along to another, and letting go goes there.
		await browser.click(docked(made.quiet));
		await shows(page, made.quiet);
		await pause(500);
		const [from, to] = [await middle(docked(made.quiet)), await middle(docked(made.asks))];
		await touch("touchStart", from);
		await pause(600);
		assert.equal(await held(), "Compare desks");
		for (let step = 1; step <= 8; step++)
			await touch("touchMove", { x: from.x + ((to.x - from.x) * step) / 8, y: from.y });
		await pause(100);
		assert.equal(await held(), "Add Apple Pay");
		await touch("touchEnd");
		await shows(page, made.asks);
		assert.equal(await held(), null);

		// Let go off the strip, it goes nowhere.
		await pause(500);
		const start = await middle(docked(made.quiet));
		await touch("touchStart", start);
		await pause(600);
		for (let step = 1; step <= 8; step++) await touch("touchMove", { x: start.x, y: start.y - step * 20 });
		await pause(100);
		assert.equal(await held(), null);
		await touch("touchEnd");
		await pause(500);
		await shows(page, made.asks);

		// A swipe along it is no hold, also where the page is too busy to see it at once.
		const swiped = await middle(docked(made.asks));
		await touch("touchStart", { x: swiped.x + 60, y: swiped.y });
		const busy = browser.evaluate(
			`(() => { const from = performance.now(); while (performance.now() - from < 700); })()`,
		);
		const moves = [40, 20, 10, 0].map((by) => touch("touchMove", { x: swiped.x + by, y: swiped.y }));
		await Promise.all([busy, ...moves]);
		const other = await middle(docked(made.quiet));
		await touch("touchMove", other);
		assert.equal(await held(), null);
		await touch("touchEnd");
		await pause(600);
		await shows(page, made.asks);

		// Who needs the person stands first, lit.
		await say("And now?");
		await browser.click(docked(made.quiet));
		await browser.wait(
			`document.querySelector("[data-studio-docked]")?.dataset.studioDocked === "${made.asks}" && document.querySelector('${docked(made.asks)} [data-mood="wants"]') !== null`,
		);

		// A keyboard that takes room from the page takes the dock's.
		await browser.size({ ...PHONE, height: PHONE.height - 320 });
		await browser.wait(`document.querySelector("[data-studio-dock]").getBoundingClientRect().height === 0`);
		await browser.size(PHONE);
		await browser.wait(`document.querySelector("[data-studio-dock]").getBoundingClientRect().height > 0`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});
