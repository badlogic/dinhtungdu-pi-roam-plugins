// The Lita's files becoming Coffee's: a shot Lita Bridge dropped waits on the Bar to be tasted, its cup shows what the
// machine measured, and the machine's profiles are recipes. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// COFFEE_SHOTS=<folder> keeps screenshots.
import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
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
						key: 2,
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
		await browser.wait(says("Lita button"));
		await browser.wait(says("7 s at 3 bar → 20 s at 9 bar · to 36 g"));
		await shot("recipes");
	} finally {
		await page.close(context);
	}
});

it("pulls a shot live and sends a profile, on a phone", { skip: BROWSER_SKIP }, async () => {
	const folder = await mkdtemp(join(tmpdir(), "coffee-lita-live-"));
	process.env.COFFEE_LITA_DIR = folder;
	const page = await openPage(
		{ plugins: [ROOT], leaveOut: ["onboarding"], as: owner, viewport: PHONE, colorScheme: "light" },
		context,
	);
	const { browser } = page;
	const shot = async (what: string) => {
		if (process.env.COFFEE_SHOTS !== undefined)
			await browser.screenshot(join(process.env.COFFEE_SHOTS, `live-${what}.png`));
	};
	const status = () =>
		writeFile(
			join(folder, "status.json"),
			JSON.stringify({ at: Date.now(), brewTemp: 93.8, steamTemp: 124, pressure: 0 }),
		).then(() =>
			writeFile(join(folder, "scale.json"), JSON.stringify({ at: Date.now(), name: "ACAIAL1", weight: 0.2 })),
		);
	const commands = async () =>
		(await readdir(join(folder, "commands")).catch(() => [] as string[])).map((name) => name.replace(/\.json$/, ""));
	const commandOf = async (kind: string) => {
		for (const name of (await readdir(join(folder, "commands")).catch(() => [] as string[])).filter((each) =>
			each.endsWith(".json"),
		)) {
			const body = JSON.parse(await readFile(join(folder, "commands", name), "utf8")) as { kind: string };
			if (body.kind === kind) return body;
		}
		return undefined;
	};
	const until = async (check: () => Promise<boolean>) => {
		for (let i = 0; i < 100; i++) {
			if (await check()) return;
			await new Promise((resolve) => setTimeout(resolve, 100));
		}
		throw new Error("waited too long");
	};
	try {
		await status();
		await writeFile(
			join(folder, "profiles.json"),
			JSON.stringify({
				mode: 2,
				keys: [
					{
						key: 2,
						header: [1, 1, 1, 1, 70, 0, 0],
						weightMode: false,
						variablePressure: true,
						totalFlow: 70,
						totalWeight: 0,
						stages: [
							{ seconds: 12, pressure: 0, flow: 2, wait: 0, byFlow: true },
							{ seconds: 25, pressure: 8.5, flow: 0, wait: 0, byFlow: false },
						],
					},
				],
			}),
		);
		await page.open("/?app=tung.coffee.app");
		await browser.wait(press("Add a bag"));
		await browser.wait(press("Add without a photo"));
		await browser.wait(says("Details"));
		await browser.wait(press("Shelf"));
		await browser.wait(press("Bar"));
		await status();
		await browser.wait(press("Pull a shot"));
		await browser.wait(says("Hold to start"));
		// The button's profile has arrived: the instrument shows where it stops.
		await browser.wait(says("70 ml"));
		await until(async () => (await readFile(join(folder, "hold.json"), "utf8").catch(() => "")) !== "");

		// Held, it asks Lita Bridge to start with the button's profile in the working slot; a tap alone would not.
		await browser.evaluate(
			`(() => { const b = [...document.querySelectorAll("[data-tung-coffee] button")].find((b) => b.textContent.trim() === "Hold to start"); b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); })()`,
		);
		await until(async () => (await commandOf("start")) !== undefined);
		const start = (await commandOf("start")) as unknown as { key: number; profile: { stages: unknown[] } };
		if (start.key !== 1 || start.profile.stages.length !== 2) throw new Error(`wrong start ${JSON.stringify(start)}`);
		await shot("ready");

		// The shot streams in: readouts, curve, and Stop.
		const points = Array.from({ length: 40 }, (_, i) => [
			i * 0.5,
			i < 14 ? 2 : 8.4,
			i < 14 ? 2 : 1,
			i * 1.5,
			Math.max(0, (i - 12) * 1.4),
		]);
		const started = Date.now() - 20_000;
		await status();
		await writeFile(join(folder, "live.json"), JSON.stringify({ active: true, started, points }));
		await browser.wait(press("Stop"));
		await until(async () => (await commandOf("stop")) !== undefined);
		await browser.wait(says("8.4"));
		// The scale: named in the machine's line, its grams a reading of their own.
		await browser.wait(says("0.2 g"));
		await browser.wait(says("37.8G"));
		await shot("pulling");

		// It ends: the shot's file becomes a brew, and Taste opens it.
		await status();
		await mkdir(join(folder, "shots"), { recursive: true });
		await writeFile(
			join(folder, "shots", "9.json"),
			JSON.stringify({
				at: new Date(started).toISOString(),
				source: "live",
				seconds: 19.5,
				volume: 58,
				weight: 37.8,
				points,
			}),
		);
		await writeFile(join(folder, "live.json"), JSON.stringify({ active: false, last: "9.json", started, points }));
		// While pulling, and until its brew is saved, Taste waits; then it opens the machine's brew.
		await browser.wait(says("Saving the shot…"));
		await browser.wait(
			`[...document.querySelectorAll("[data-tung-coffee] button")].some((b) => b.textContent.trim() === "Taste" && !b.disabled)`,
		);
		await browser.wait(press("Taste"));
		await browser.wait(says("How did it taste?"));
		await browser.wait(tapCompass(-0.6, 0));
		await browser.wait(press("Save cup"));
		await browser.wait(says("58 ml"));
		// Weighed, the cup's yield is the scale's grams.
		await browser.wait(says("37.8 g"));
		await browser.wait(says("as the Lita measured the shot"));

		// The key's profile: change a stage and send it.
		await browser.wait(press("New bean"));
		await browser.wait(press("Shelf"));
		await browser.wait(press("Recipes"));
		await browser.wait(
			`(() => { const b = [...document.querySelectorAll("[data-tung-coffee] button")].find((b) => b.textContent.startsWith("Lita button")); b?.click(); return b !== undefined; })()`,
		);
		await browser.wait(says("Stops at"));
		await status();
		await browser.wait(press("Set on the button"));
		await until(async () => (await commandOf("write")) !== undefined);
		const write = (await commandOf("write")) as unknown as {
			key: number;
			profile: { stages: unknown[]; totalFlow: number };
		};
		if (write.key !== 2 || write.profile.stages.length !== 2 || write.profile.totalFlow !== 70)
			throw new Error(`wrong write ${JSON.stringify(write)}`);
		await shot("editor");
		void commands;
	} finally {
		await page.close(context);
	}
});

it("weighs with the scale alone, the Lita off, on a phone", { skip: BROWSER_SKIP }, async () => {
	const folder = await mkdtemp(join(tmpdir(), "coffee-scale-"));
	process.env.COFFEE_LITA_DIR = folder;
	const page = await openPage(
		{ plugins: [ROOT], leaveOut: ["onboarding"], as: owner, viewport: PHONE, colorScheme: "dark" },
		context,
	);
	const { browser } = page;
	const weigh = (grams: number) =>
		writeFile(join(folder, "scale.json"), JSON.stringify({ at: Date.now(), name: "ACAIAL12294", weight: grams }));
	const tares = async () => {
		let n = 0;
		for (const name of (await readdir(join(folder, "commands")).catch(() => [] as string[])).filter((each) =>
			each.endsWith(".json"),
		))
			if ((JSON.parse(await readFile(join(folder, "commands", name), "utf8")) as { kind: string }).kind === "tare")
				n++;
		return n;
	};
	const until = async (check: () => Promise<boolean>) => {
		for (let i = 0; i < 100; i++) {
			if (await check()) return;
			await new Promise((resolve) => setTimeout(resolve, 100));
		}
		throw new Error("waited too long");
	};
	try {
		await page.open("/?app=tung.coffee.app");
		await browser.wait(press("Add a bag"));
		await browser.wait(press("Add without a photo"));
		await browser.wait(says("Details"));
		await browser.wait(press("Shelf"));
		await browser.wait(press("Bar"));
		await browser.wait(press("Pull a shot"));
		// No Lita: the plain timer, and the scale's grams above it with Tare.
		await weigh(0.4);
		await browser.wait(says("0.4g · ACAIAL12294"));
		await browser.wait(says("Tap to start"));
		await browser.wait(press("Tare"));
		await until(async () => (await tares()) === 1);
		if (process.env.COFFEE_SHOTS !== undefined)
			await browser.screenshot(join(process.env.COFFEE_SHOTS, "scale-alone.png"));
		// Starting the timer tares; stopping it takes the yield from the scale.
		await browser.wait(
			`(() => { const b = document.querySelector('[data-tung-coffee] button[aria-label="Start the shot"]'); b?.click(); return b !== null; })()`,
		);
		await until(async () => (await tares()) === 2);
		await weigh(36.4);
		await browser.wait(says("36.4g"));
		await browser.wait(
			`(() => { const b = document.querySelector('[data-tung-coffee] button[aria-label="Stop the shot"]'); b?.click(); return b !== null; })()`,
		);
		await browser.wait(`[...document.querySelectorAll("[data-tung-coffee] input")].some((i) => i.value === "36.4")`);
	} finally {
		await page.close(context);
	}
});
