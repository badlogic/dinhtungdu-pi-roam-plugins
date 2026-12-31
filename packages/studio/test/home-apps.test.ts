// On a phone, a swipe right on Home slides it off the apps, as Coding's off its list, and a press on one goes there; a swipe up and down
// doesn't, also after Coding, whose own swipe is for its list. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN. HOME_SHOTS=<folder> keeps a picture.
import assert from "node:assert/strict";
import { it } from "node:test";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { BROWSER_SKIP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { homeWorld, much } from "./home-world.ts";

const DRAWER = "[data-studio-home-apps]";
const shown = `(document.querySelector(${JSON.stringify(DRAWER)}) !== null)`;

it("brings the apps on a swipe right on Home, on a phone", { skip: BROWSER_SKIP, timeout: 60_000 }, async () => {
	const world = await homeWorld({ viewport: PHONE });
	const { browser, page } = world;
	const swipe = async (dx: number, dy: number) => {
		const at = (step: number) => [{ x: 80 + (dx * step) / 10, y: 400 + (dy * step) / 10 }];
		await browser.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
		for (let step = 1; step <= 10; step++)
			await browser.call("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(step) });
		await browser.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
	};
	try {
		await much(world);
		await page.open("/");
		const home = "document.querySelector('[data-studio-home] [data-studio-group]')?.checkVisibility() === true";
		await browser.wait(home);
		// As a person comes back from Coding, whose list is kept on the page.
		await browser.click(`[data-studio-app="${CodingApp}"]`);
		await browser.wait("document.querySelector('[data-coding-drawer-kept]') !== null");
		await browser.click('[data-studio-app="tung.studio.home"]');
		await browser.wait(home);
		await swipe(0, -200);
		await swipe(-150, 0);
		assert.equal(await browser.evaluate(shown), false);
		await swipe(260, 10);
		await browser.wait(shown);
		await browser.wait(`document.querySelector('${DRAWER} [data-studio-home-app="${CodingApp}"]') !== null`);
		// It lies under the page, slid off it as Coding's list is, which stays hidden.
		await browser.wait(
			`(() => { const box = document.querySelector('${DRAWER}').getBoundingClientRect(); const at = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2); return at !== null && at.closest('${DRAWER}') !== null; })()`,
		);
		await browser.wait("document.documentElement.hasAttribute('data-studio-list-open')");
		assert.equal(
			await browser.evaluate("document.querySelector('[data-coding-drawer-kept]').checkVisibility()"),
			false,
		);
		assert.ok(await browser.evaluate(`document.querySelector('${DRAWER} [data-studio-home-app="settings"]') !== null`));
		await world.shot("home-apps-phone");
		await browser.click(`${DRAWER} [data-studio-home-app="${CodingApp}"]`);
		await browser.wait(`!${shown} && document.querySelector('[data-studio-home]')?.checkVisibility() !== true`);
		// There, the same swipe is Coding's again: its list.
		await browser.wait(
			"document.querySelector('[data-coding-drawer-kept]')?.parentElement?.checkVisibility() === true && document.querySelector('[data-coding-rail-open]') !== null",
		);
		await swipe(260, 10);
		await browser.wait("document.querySelector('[data-coding-drawer][data-open]') !== null");
		assert.equal(await browser.evaluate(shown), false);
		assert.deepEqual(browser.errors, []);
	} finally {
		await world.close();
	}
});
