// Coffee in a browser, the loop as Tung goes round it: a bag on the shelf, the Bar, a shot timed, a tap on the compass,
// and the change it gives coming back as the next shot's grind. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// COFFEE_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
// Never the real Lita Bridge folder: a test Pi would take in the machine's shots, and see it in reach.
process.env.COFFEE_LITA_DIR = mkdtempSync(join(tmpdir(), "coffee-lita-none-"));
const APP = "/?app=tung.coffee.app";
const press = (text: string) =>
	`(() => { const b = [...document.querySelectorAll("[data-tung-coffee] button")].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); b?.click(); return b !== undefined; })()`;
const pressLabel = (label: string, tag = "button") =>
	`(() => { const b = document.querySelector('[data-tung-coffee] ${tag}[aria-label=${JSON.stringify(label)}]'); b?.dispatchEvent(new MouseEvent("click", { bubbles: true })); return b !== null; })()`;
/** Types into the field or tile whose label reads `label`, and leaves it, as a finger does. */
const typeInto = (label: string, value: string) =>
	`(() => { const l = [...document.querySelectorAll("[data-tung-coffee] label")].find((l) => l.textContent.trim().startsWith(${JSON.stringify(label)}) || l.textContent.trim().endsWith(${JSON.stringify(label)})); const i = l?.querySelector("input, textarea") ?? (l?.htmlFor ? document.getElementById(l.htmlFor) : l?.parentElement?.querySelector("input, textarea")); if (!i) return false; i.focus(); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), "value").set; set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event("input", { bubbles: true })); i.blur(); return true; })()`;
const says = (text: string) =>
	`document.querySelector("[data-tung-coffee]")?.textContent.includes(${JSON.stringify(text)})`;
/** A tap on the compass at (x, y), each -1 to 1. */
const tapCompass = (x: number, y: number) =>
	`(() => { const s = document.querySelector('[data-tung-coffee] svg[data-picks]'); if (!s) return false; const r = s.getBoundingClientRect(); const k = 100 / 122 / 2 * r.width; const at = { clientX: r.left + r.width / 2 + ${x} * k, clientY: r.top + r.height / 2 - ${y} * k, pointerId: 1, buttons: 1, bubbles: true }; s.dispatchEvent(new PointerEvent("pointerdown", at)); s.dispatchEvent(new PointerEvent("pointerup", at)); return true; })()`;

/** A finger put down at (x, y), moved to each point in `through`, and lifted only when `lift`. */
const dragCompass = (x: number, y: number, through: [number, number][], lift: boolean) =>
	`(() => { const s = document.querySelector('[data-tung-coffee] svg[data-picks]'); if (!s) return false; const r = s.getBoundingClientRect(); const k = 100 / 122 / 2 * r.width; const at = (x, y) => ({ clientX: r.left + r.width / 2 + x * k, clientY: r.top + r.height / 2 - y * k, pointerId: 1, buttons: 1, bubbles: true }); s.dispatchEvent(new PointerEvent("pointerdown", at(${x}, ${y}))); for (const [x, y] of ${JSON.stringify(through)}) s.dispatchEvent(new PointerEvent("pointermove", at(x, y))); if (${lift}) s.dispatchEvent(new PointerEvent("pointerup", at(${JSON.stringify(through.at(-1) ?? [x, y])}[0], ${JSON.stringify(through.at(-1) ?? [x, y])}[1]))); return true; })()`;

for (const [name, viewport, scheme] of [
	["desktop", DESKTOP, "light"],
	["phone", PHONE, "dark"],
] as [string, Viewport, "light" | "dark"][])
	it(`goes round the loop, on a ${name}`, { skip: BROWSER_SKIP }, async () => {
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
			await browser.wait(says("Add a bag"));
			await shot("empty");
			await browser.wait(press("Add a bag"));
			await browser.wait(press("Add without a photo"));
			await browser.wait(typeInto("Name", "Kenya Kiambu"));
			await browser.wait(
				typeInto("Roasted (YYYY-MM-DD)", new Date(Date.now() - 9 * 864e5).toISOString().slice(0, 10)),
			);
			await browser.wait(typeInto("Tasting notes", "dark chocolate, dried berries"));
			await browser.wait(says("day 9, at its best"));
			await browser.wait(press("Shelf"));
			await browser.wait(press("Bar"));
			await browser.wait(says("On the bar"));
			await shot("bar");

			await browser.wait(press("Pull a shot"));
			await browser.wait(says("Tap to start"));
			for (const [label, value] of [
				["dose g", "18"],
				["yield g", "36"],
				["grind", "3.3"],
			])
				assert.ok(await browser.evaluate<boolean>(typeInto(label, value)));
			await browser.wait(pressLabel("Start the shot"));
			await browser.wait(says("Tap to stop"));
			await browser.wait(pressLabel("Stop the shot"));
			await shot("brew");
			await browser.wait(press("Taste"));
			await browser.wait(says("How did it taste?"));
			await browser.wait(tapCompass(-0.7, 0));
			await browser.wait(says("sour"));
			await shot("taste");
			await browser.wait(press("Save cup"));
			await browser.wait(says("Grind 3.1 (finer)"));
			await shot("cup");

			await browser.wait(press("Brew the next one"));
			await browser.wait(
				`[...document.querySelectorAll("[data-tung-coffee] input")].some((i) => i.value === "3.1")`,
			);
			await browser.wait(press("Taste"));
			// A drag through the middle opens nothing while the finger is down (it flickered: the wheel opened, scrolled the
			// compass under the finger, closed, many times a second). Lifted near the middle, it opens.
			await browser.wait(
				dragCompass(
					0.7,
					0,
					[
						[0.3, 0],
						[0.1, 0.05],
						[0.05, 0.05],
					],
					false,
				),
			);
			assert.equal(await browser.evaluate<boolean>(says("what do you taste?")), false);
			await browser.wait(dragCompass(0.05, 0.05, [[0.1, 0.05]], true));
			await browser.wait(says("what do you taste?"));
			await browser.wait(pressLabel("Dark chocolate", "g"));
			await browser.wait(pressLabel("Brown sugar", "g"));
			await browser.wait(says("Dark chocolate, Brown sugar"));
			await browser.wait(
				`(() => { const r = document.querySelector('[aria-label="Tasting wheel"]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()`,
			);
			await shot("wheel");
			await browser.wait(press("Save cup"));
			await browser.wait(says("Keep it"));
			await browser.wait(press("Kenya Kiambu"));
			await browser.wait(says("You taste"));
			await browser.wait(says("1 of the bag's 2 notes found"));
			await shot("bean");
			await browser.wait(press("Shelf"));
			await browser.wait(says("Drink first"));
			await shot("shelf");
			await browser.wait(press("Bar"));
			await browser.wait(says("Keep it"));
			await shot("bar-next");
		} finally {
			await page.close(context);
		}
	});
