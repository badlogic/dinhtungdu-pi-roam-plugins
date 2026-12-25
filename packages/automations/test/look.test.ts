// How the automations look, with names and prompts as long as real ones: nothing wider than the screen, one row like the
// next, what is pressed as large as a finger, and the main button in sight however long the text. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; AUTOMATIONS_SHOTS=<folder> keeps screenshots, AUTOMATIONS_BESIDE=studio runs
// it with other plugins on.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { LONG_PROMPT, openShop, STILL, there } from "./shop.ts";

const OURS = "[data-automations], [data-automation-form], [data-automation-sheet], [data-automation-page]";
type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

const look = (name: string, viewport: Viewport, colorScheme: "light" | "dark") =>
	it(`stands on a ${name}`, { skip: BROWSER_SKIP }, async () => {
		const { page, seed, shot, app } = await openShop({ viewport, colorScheme });
		const { browser } = page;
		/** Its screenshot, and that all of it is on the screen from side to side. */
		const fits = async (what: string) => {
			await browser.wait(STILL);
			await shot(`${what}-${name}`);
			const wide = await browser.evaluate<string[]>(`[...document.querySelectorAll(${JSON.stringify(OURS)})]
				.flatMap((one) => [one, ...one.querySelectorAll("*")])
				.filter((one) => { const at = one.getBoundingClientRect(); return at.width > 1 && (at.right > innerWidth + 0.5 || at.left < -0.5); })
				.map((one) => one.tagName + ": " + one.textContent.slice(0, 40))`);
			assert.deepEqual(wide, [], `${what}: wider than the screen`);
			assert.ok(
				await browser.evaluate(
					`[...document.querySelectorAll(${JSON.stringify(OURS)})].every((one) => one.scrollWidth <= one.clientWidth)`,
				),
				`${what}: scrolls sideways`,
			);
		};
		const boxes = (selector: string) =>
			browser.evaluate<Box[]>(
				`[...document.querySelectorAll(${JSON.stringify(selector)})].map((one) => { const { x, y, width, height } = one.getBoundingClientRect(); return { x, y, width, height }; })`,
			);
		/** The one main button is in sight, whatever stands over it. */
		const inSight = async (selector: string) => {
			const [button] = await boxes(selector);
			assert.ok(button !== undefined, `${selector} is there`);
			assert.ok(button.y >= 0 && button.y + button.height <= viewport.height, `${selector} is in sight`);
			// Its lower edge too: what scrolls around it doesn't cut it.
			assert.ok(
				await browser.evaluate(
					`document.elementFromPoint(${button.x + button.width / 2}, ${button.y + button.height - 2})?.closest(${JSON.stringify(selector)}) != null`,
				),
				`${selector} is whole`,
			);
			if (viewport.phone) assert.ok(button.height >= 44, `${selector} is as large as a finger`);
		};
		const close = async () => {
			await browser.back();
			await browser.wait(`document.querySelector("[role=dialog]") === null`);
			await browser.wait(STILL);
		};
		const press = async (selector: string) => {
			await browser.wait(there(selector));
			await browser.wait(STILL);
			await browser.click(selector);
		};
		try {
			await page.open(app);
			await browser.wait(there("[data-automation-new]"));
			await fits("empty");
			const ids = await seed();
			const count = Object.keys(ids).length;
			await browser.wait(`document.querySelectorAll("[data-automation]").length === ${count}`);
			await fits("list");
			const rows = await boxes("[data-automation]");
			assert.equal(new Set(rows.map((row) => Math.round(row.height))).size, 1, "every row is as high as the next");
			assert.ok((rows[0]?.height ?? 0) >= (viewport.phone ? 60 : 52));
			if (viewport.phone)
				for (const more of await boxes("[data-automation-more]"))
					assert.ok(more.width >= 44 && more.height >= 44, "… is as large as a finger");
			if (viewport.phone) {
				const [add] = await boxes("[data-automation-new]");
				assert.ok(add !== undefined && add.height >= 36);
				const [middle, reach] = [add.y + add.height / 2, 21];
				for (const y of [middle - reach, middle + reach])
					assert.ok(
						await browser.evaluate(
							`document.elementFromPoint(${add.x + add.width / 2}, ${y})?.closest("[data-automation-new]") !== null`,
						),
						"New answers a finger over 44",
					);
			}

			// Under a pointer "…" stands where the times stood; a finger has it always.
			if (!viewport.phone) {
				const [row] = await boxes(`[data-automation="${ids.late}"]`);
				assert.ok(row !== undefined);
				const at = { x: row.x + 40, y: row.y + row.height / 2 };
				await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
				await browser.wait(
					`getComputedStyle(document.querySelector('[data-automation="${ids.late}"] [data-automation-more]')).opacity === "1"`,
				);
				await fits("hover");
				// By keys too: the row has the ring, and its "…" is there for the next Tab.
				await browser.evaluate(`document.querySelector("[data-automation-new]").focus()`);
				for (const type of ["keyDown", "keyUp"])
					await browser.call("Input.dispatchKeyEvent", {
						type,
						key: "Tab",
						code: "Tab",
						windowsVirtualKeyCode: 9,
					});
				await browser.wait(`document.activeElement?.matches("[data-automation-open]:focus-visible")`);
				await fits("focus");
				assert.equal(
					await browser.evaluate(
						`getComputedStyle(document.activeElement.closest("[data-automation]")).outlineStyle`,
					),
					"solid",
				);
			}

			// What failed and has no session says why in its sheet; a press on its row opens it.
			await press(`[data-automation="${ids.failed}"] [data-automation-open]`);
			await browser.wait(there("[data-automation-sheet] [data-automation-why]"));
			await fits("sheet-failed");
			await inSight('[data-automation-main="runNow"]');
			await press("[data-automation-remove]");
			await browser.wait(there("[data-automation-confirm]"));
			await fits("delete");
			await close();

			// The longest one: its prompt scrolls in a room of its own.
			await press(`[data-automation="${ids.paused}"] [data-automation-more]`);
			await browser.wait(there('[data-automation-main="resume"]'));
			await fits("sheet-paused");
			await inSight('[data-automation-main="resume"]');
			await close();
			await press(`[data-automation="${ids.long}"] [data-automation-more]`);
			await browser.wait(there("[data-automation-sheet]"));
			await press("[data-automation-change]");
			await browser.wait(there('[data-automation-form="change"]'));
			await browser.wait(STILL);
			assert.equal(await browser.evaluate(there("[data-automation-save]")), false, "nothing to save yet");
			await browser.click('[data-automation-day="3"]');
			await browser.wait(there("[data-automation-save]"));
			await fits("change");
			await inSight("[data-automation-save]");
			await close();

			// What Pi refuses is said where it was asked.
			await press(`[data-automation="${ids.limited}"] [data-automation-more]`);
			await press('[data-automation-main="runNow"]');
			await browser.wait(there("[data-automation-sheet] [data-error-line]"));
			await fits("error");
			await close();

			await press("[data-automation-new]");
			await browser.wait(there('[data-automation-form="new"]'));
			await browser.wait(STILL);
			for (const kind of ["daily", "weekly", "every", "once"]) {
				await browser.click(`[data-automation-kind="${kind}"]`);
				await fits(`new-${kind}`);
				// None of them begins with a time that has passed.
				assert.notEqual(
					await browser.evaluate(`document.querySelector("[data-automation-first]").dataset.automationFirst`),
					"",
				);
			}
			await browser.type("[data-automation-prompt]", LONG_PROMPT);
			await browser.click('[data-automation-kind="weekly"]');
			await fits("new-long");
			await inSight("[data-automation-make]");
			if (viewport.phone)
				for (const day of await boxes("[data-automation-day]")) assert.ok(day.height >= 44 && day.width >= 44);
			await browser.click("[data-automation-place]");
			await browser.wait(there("[data-pick-option]"));
			await fits("where");
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	});

const nowhere = () =>
	it("says what is missing where nothing can run yet", { skip: BROWSER_SKIP }, async () => {
		const { page, shot, app } = await openShop({ viewport: PHONE, colorScheme: "light", bare: true });
		const { browser } = page;
		try {
			await page.open(app);
			await browser.wait(there("[data-automation-new]"));
			await browser.click("[data-automation-new]");
			await browser.wait(there("[data-automation-nowhere]"));
			await browser.wait(STILL);
			await shot("nowhere");
		} finally {
			await page.close(context);
		}
	});

describe("its look", { concurrency: true }, () => {
	look("phone-light", PHONE, "light");
	look("phone-dark", PHONE, "dark");
	look("wide-phone", { ...PHONE, width: 420 }, "light");
	look("desktop-light", DESKTOP, "light");
	look("desktop-dark", DESKTOP, "dark");
	nowhere();
});
