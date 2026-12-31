// Coffee in a browser: the shelf, a brew logged by hand, and the change for the next one. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; COFFEE_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const APP = "/?app=tung.coffee.app";
const press = (text: string) =>
	`(() => { const b = [...document.querySelectorAll("[data-tung-coffee] button")].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); b?.click(); return b !== undefined; })()`;
const typeInto = (label: string, value: string) =>
	`(() => { const l = [...document.querySelectorAll("[data-tung-coffee] label")].find((l) => l.firstChild?.textContent === ${JSON.stringify(label)}); const i = l?.querySelector("input, textarea"); if (!i) return false; const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), "value").set; set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`;
const says = (text: string) =>
	`document.querySelector("[data-tung-coffee]")?.textContent.includes(${JSON.stringify(text)})`;

for (const [name, viewport, scheme] of [
	["desktop", DESKTOP, "light"],
	["phone", PHONE, "dark"],
] as [string, Viewport, "light" | "dark"][])
	it(`logs a shot and says what to change, on a ${name}`, { skip: BROWSER_SKIP }, async () => {
		const page = await openPage(
			{ plugins: [ROOT], leaveOut: ["onboarding"], as: owner, viewport, colorScheme: scheme },
			context,
		);
		const { browser } = page;
		const shot = async (what: string) => {
			if (process.env.COFFEE_SHOTS !== undefined)
				await browser.screenshot(join(process.env.COFFEE_SHOTS, `${name}-${what}.png`));
		};
		try {
			await page.open(APP);
			await browser.wait(says("Photo of the bag"));
			await shot("shelf");
			await browser.wait(press("Log brew"));
			await browser.wait(says("Save brew"));
			for (const [label, value] of [
				["Dose g", "18"],
				["Yield g", "36"],
				["Time s", "22"],
				["Grind", "3.3"],
			])
				assert.ok(await browser.evaluate<boolean>(typeInto(label, value)));
			await browser.wait(press("sour"));
			await browser.wait(says("1:2.0"));
			await shot("log");
			await browser.wait(press("Save brew"));
			await browser.wait(says("Next brew"));
			assert.ok(await browser.evaluate<boolean>(says("Grind 3.1 (finer)")));
			await shot("next");
			await browser.wait(press("Brews"));
			await browser.wait(says("18 → 36 g"));
			await shot("brews");
		} finally {
			await page.close(context);
		}
	});
