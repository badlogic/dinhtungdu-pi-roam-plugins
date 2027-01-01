// The Lita's files becoming Coffee's: a shot Lita Bridge dropped waits on the Bar to be tasted, its cup shows what the
// machine measured, and the machine's profiles are recipes. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// COFFEE_SHOTS=<folder> keeps screenshots.
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const press = (text: string) =>
	`(() => { const b = [...document.querySelectorAll("[data-tung-coffee] button")].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); b?.click(); return b !== undefined; })()`;
const says = (text: string) =>
	`document.querySelector("[data-tung-coffee]")?.textContent.includes(${JSON.stringify(text)})`;
const tapCompass = (x: number, y: number) =>
	`(() => { const s = document.querySelector('[data-tung-coffee] svg[data-picks]'); if (!s) return false; const r = s.getBoundingClientRect(); const k = 100 / 122 / 2 * r.width; const at = { clientX: r.left + r.width / 2 + ${x} * k, clientY: r.top + r.height / 2 - ${y} * k, pointerId: 1, buttons: 1, bubbles: true }; s.dispatchEvent(new PointerEvent("pointerdown", at)); s.dispatchEvent(new PointerEvent("pointerup", at)); return true; })()`;

it("takes a shot and the profiles from Lita Bridge, on a phone", { skip: BROWSER_SKIP }, async () => {
	const folder = await mkdtemp(join(tmpdir(), "coffee-lita-"));
	process.env.COFFEE_LITA_DIR = folder;
	const page = await openPage(
		{ plugins: [ROOT], leaveOut: ["onboarding"], as: owner, viewport: PHONE, colorScheme: "dark" },
		context,
	);
	const { browser } = page;
	const shot = async (what: string) => {
		if (process.env.COFFEE_SHOTS !== undefined)
			await browser.screenshot(join(process.env.COFFEE_SHOTS, `lita-${what}.png`));
	};
	try {
		await page.open("/?app=tung.coffee.app");
		await browser.wait(press("Add a bag"));
		await browser.wait(press("Add without a photo"));
		await browser.wait(says("Details"));

		const points = Array.from({ length: 60 }, (_, i) => {
			const t = i * 0.5;
			const bar = t < 7 ? 3 : t < 10 ? 3 + (t - 7) * 2 : Math.max(6, 9 - (t - 10) * 0.15);
			return [t, Math.round(bar * 10) / 10, t < 7 ? 1 : 2, Math.round(t * 1.4)];
		});
		await mkdir(join(folder, "shots"), { recursive: true });
		await writeFile(
			join(folder, "shots", "1.json"),
			JSON.stringify({
				at: new Date().toISOString(),
				source: "live",
				seconds: 29.5,
				volume: 41,
				peakPressure: 9,
				brewTemp: 93.4,
				points,
			}),
		);
		await writeFile(
			join(folder, "profiles.json"),
			JSON.stringify({
				mode: 3,
				keys: [
					{
						key: 1,
						weightMode: true,
						variablePressure: true,
						totalFlow: 0,
						totalWeight: 36,
						stages: [
							{ seconds: 7, pressure: 3, flow: 0, wait: 0, byFlow: false },
							{ seconds: 20, pressure: 9, flow: 0, wait: 0, byFlow: false },
						],
					},
				],
			}),
		);

		await browser.wait(press("Shelf"));
		await browser.wait(press("Bar"));
		await browser.wait(says("Shot from the Lita"));
		await browser.wait(says("29.5 s · 41 ml"));
		await shot("bar");
		await browser.wait(press("Taste it"));
		await browser.wait(tapCompass(0.6, 0));
		await browser.wait(press("Save cup"));
		await browser.wait(says("as the Lita measured the shot"));
		await browser.wait(says("41 ml"));
		await shot("cup");
		await browser.wait(press("New bean"));
		await browser.wait(press("Shelf"));
		await browser.wait(press("Bar"));
		await browser.wait(`!(${says("Shot from the Lita")})`);
		await browser.wait(press("Recipes"));
		await browser.wait(says("Lita key 1"));
		await browser.wait(says("7 s at 3 bar → 20 s at 9 bar · to 36 g"));
		await shot("recipes");
	} finally {
		await page.close(context);
	}
});
