// A project's worktree settings as a person meets them, on a desktop or on a phone (a test file each): in the project's
// Settings, Pi's own first, the project's made by the switch beside the message field, and both showing the same.
// Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; WORKTREES_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { faults } from "./faults.ts";
import { openShop, there } from "./pull-page.ts";

const SWITCH = "[data-tung-worktree-start]";
const STARTS = "[data-tung-worktree-starts]";
const DRAWER = "[data-coding-rail-open]";
const shown = (selector: string) =>
	`((document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect().height ?? 0) > 0)`;
/** Presses the row or button whose words begin so. */
const press = (words: string) =>
	`[...document.querySelectorAll("button, a, [role=menuitem]")].filter((each) => each.textContent.replace(/\\s/g, "").startsWith(${JSON.stringify(words.replaceAll(" ", ""))}) && each.getBoundingClientRect().height > 0).at(-1)`;

export function settingsWalk(size: "desktop" | "phone"): void {
	it(`shows a project's worktree settings in its Settings, on a ${size}`, { skip: BROWSER_SKIP }, async () => {
		const { browser, server, project, open, shot, close } = await openShop(size);
		const click = async (words: string) => {
			await browser.wait(`${press(words)} !== undefined`);
			await browser.evaluate(`${press(words)}.click()`);
		};
		try {
			// From the project's row in the sidebar, which a phone has behind a button; Studio's own there is another.
			const row = `[data-coding-row="${project}"]`;
			if (!(await browser.evaluate(shown(row))) && (await browser.evaluate(there(DRAWER))))
				await browser.click(DRAWER);
			await browser.wait(shown(row));
			await browser.evaluate(
				size === "phone"
					? `[...document.querySelector('${row}').parentElement.querySelectorAll("button")].at(-1).click()`
					: `document.querySelector('${row}').dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 60, clientY: 90 }))`,
			);
			await click("Settings");
			await browser.wait(there("[data-things-workspace-settings]"));
			await browser.wait(`${press("Worktrees")} !== undefined`);
			await shot("project-settings");
			await click("Worktrees");
			await browser.wait(there(`${STARTS.replace("]", '="on"]')}`));
			await shot("settings-own");
			assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
			// Both ways are there, a press changes each, and the switch beside the message field says the same.
			await browser.click('[data-tung-worktree-settings] [data-pick-option="pull"]');
			await browser.wait(`document.querySelector('[data-pick-option="pull"]').querySelectorAll("svg").length === 2`);
			// One change after another: its rows take none while one is under way.
			await browser.wait(
				`document.querySelector('${STARTS}').querySelector(":disabled, [aria-disabled=true]") === null && !document.querySelector('${STARTS}').matches(":disabled, [aria-disabled=true]")`,
			);
			await browser.evaluate(
				`document.querySelector('${STARTS}').querySelector("[role=switch], button, input")?.click() ?? document.querySelector('${STARTS}').click()`,
			);
			await browser.wait(there(`${STARTS.replace("]", '="off"]')}`));
			await shot("settings-changed");
			// Without its own the project goes by Pi's, and gets its own again from there.
			await browser.click("[data-things-delete]");
			await browser.wait(there("[data-things-confirm-go]"));
			await browser.click("[data-things-confirm-go]");
			await browser.wait(there("[data-things-workspace-settings]"));
			await click("Worktrees (from Global)");
			await browser.wait(there("[data-things-override]"));
			await shot("settings-from-above");
			await browser.click("[data-things-override]");
			await browser.wait(`${press("Make")} !== undefined`);
			await shot("settings-make");
			await click("Make");
			await browser.wait(there("[data-things-delete]"));
			await open(`/at/w/${project}`);
			await browser.wait(there(SWITCH.replace("]", '="off"]')));
			await browser.click(SWITCH);
			await browser.wait(there(SWITCH.replace("]", '="on"]')));
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(faults(server.errors), []);
		} finally {
			await close();
		}
	});
}
