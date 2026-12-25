// That a drawing looks as if Pi had drawn it: its controls beside Pi's own, on a desktop and a phone.
// Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN. VISUALS_SHOTS=<folder> keeps pictures of every part, light and
// dark; VISUALS_BESIDE=studio has the look of the plugins named with it.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { charts, containers, controls } from "./parts.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BESIDE = (process.env.VISUALS_BESIDE?.split(",") ?? []).map((name) => `${ROOT}../${name}`);
const SHOTS = process.env.VISUALS_SHOTS;
const BOX = "[data-coding-session] [data-message]";
const drawing = (at: number) => `document.querySelectorAll("[data-tung-drawing='done']")[${at}]`;

/** What is measured of the drawn controls, in the page. */
const MEASURED = `(() => {
	const one = ${drawing(0)};
	const box = (element) => { const { x, y, width, height } = element.getBoundingClientRect(); return { x, y, width, height, middle: y + height / 2 }; };
	const firstLine = (element) => { const range = document.createRange(); range.selectNodeContents(element); const { y, height } = range.getClientRects()[0]; return { middle: y + height / 2, bottom: y + height }; };
	// The form's: one at the very top of a message is cut off where the message ends.
	const button = one.querySelector("[role='form'] [data-tung-button]");
	const buttonBox = box(button);
	const tick = one.querySelector(".openui-checkbox-item-container");
	const label = tick.querySelector(".openui-checkbox-item-label");
	const hit = document.elementFromPoint(buttonBox.x + 20, buttonBox.y - 3);
	return {
		pis: [...button.classList].some((name) => name.startsWith("button-module_root")),
		button: buttonBox.height,
		field: box(one.querySelector(".openui-input")).height,
		menu: box(one.querySelector(".openui-select-trigger")).height,
		chip: box(one.querySelector(".openui-chip-item")).height,
		uneven: (() => { const row = [...one.querySelectorAll(".openui-buttons")][0]; const middles = [...row.querySelectorAll("button")].slice(0, 3).map((each) => firstLine(each).middle); return Math.max(...middles) - Math.min(...middles); })(),
		offMiddle: Math.abs(box(tick.querySelector("button")).middle - firstLine(label).middle),
		underLabel: firstLine(tick.querySelector("p")).middle - firstLine(label).middle,
		overButton: button.contains(hit),
		wide: document.documentElement.scrollWidth > innerWidth,
		cut: [...${drawing(1)}.querySelectorAll(".openui-value-card .openui-text-block__primary")].filter((element) => element.scrollWidth > element.clientWidth + 1).length,
	};
})()`;

type Measured = {
	readonly pis: boolean;
	readonly button: number;
	readonly field: number;
	readonly menu: number;
	readonly chip: number;
	/** How far apart the middles of the words on the buttons of a row are. */
	readonly uneven: number;
	readonly offMiddle: number;
	readonly underLabel: number;
	readonly overButton: boolean;
	readonly wide: boolean;
	readonly cut: number;
};

/** Draws every part in a session at `size`, keeps pictures where asked, and says what the controls measure. */
async function look(name: string, size: typeof DESKTOP): Promise<Measured> {
	const page = await openPage(
		{ plugins: [ROOT, ...BESIDE, TEST_MODEL_PROVIDER], as: owner, viewport: size, colorScheme: "light" },
		context,
	);
	const { browser, server } = page;
	try {
		await page.open(`/?app=${CodingApp}`);
		await browser.wait(`document.querySelector("[data-coding-rail]") !== null`);
		assert.deepEqual(server.errors, [], "the plugin is built");
		const root = await browser.evaluate<WorkspaceId>(
			`document.querySelector("[data-coding-rail]").dataset.codingRail`,
		);
		// Charts are only to be looked at.
		const kinds = SHOTS === undefined ? [controls, containers] : [controls, containers, charts];
		const script = kinds.map((code) => `\`\`\`openui-lang\n${code}\n\`\`\``);
		const provider = await testModelProvider(server, { workspace: root, by: page.as, script }, context);
		const session = await server.host.root(async (ctx) => {
			const by = { kind: "person", person: page.as.person } as const;
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const input = { workspace: root, name: "Every part", input: { model }, by };
			return (await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, input, ctx)).workspace;
		}, context);
		await page.open(`/w/${root}/${session}`);
		await browser.wait(`document.querySelector(${JSON.stringify(BOX)}) !== null`);
		for (const at of kinds.keys()) {
			await browser.type(BOX, "Go on");
			await browser.click("[data-coding-session] [data-composer-send]");
			await browser.wait(`${drawing(at)} !== undefined`);
		}
		// As high as all of it, so nothing scrolls away.
		await browser.size({ ...size, height: size === DESKTOP ? 7_000 : 9_000 });
		await browser.wait(`${drawing(kinds.length - 1)} !== undefined && ${drawing(0)}.getBoundingClientRect().top > 0`);
		// Laid out anew: the button is where it says it is.
		await browser.wait(
			`(() => { const button = ${drawing(0)}.querySelector("[role='form'] [data-tung-button]"); const { x, y } = button.getBoundingClientRect(); return button.contains(document.elementFromPoint(x + 20, y + 10)); })()`,
		);
		const measured = await browser.evaluate<Measured>(MEASURED);
		if (SHOTS !== undefined)
			for (const scheme of ["light", "dark"]) {
				await browser.evaluate(`document.documentElement.dataset.colorScheme = "${scheme}"`);
				await new Promise((resolve) => setTimeout(resolve, 600));
				await browser.screenshot(join(SHOTS, `parts-${name}-${scheme}.png`));
			}
		assert.deepEqual(browser.errors, []);
		return measured;
	} finally {
		await page.close(context);
	}
}

describe("a drawing's controls are Pi's", { concurrency: 2 }, () => {
	it(
		"on a desktop: one height, ticks in the middle of their line",
		{ skip: BROWSER_SKIP, timeout: 45_000 },
		async () => {
			const { pis, button, field, menu, chip, offMiddle, underLabel, cut } = await look("desktop", DESKTOP);
			assert.ok(pis, "the button is Pi's own");
			assert.deepEqual([button, chip], [32, 32]);
			// A field is as high as its line and its room, which a theme's type changes by a pixel or two.
			assert.ok(Math.abs(field - button) <= 2 && menu === field, `${field} and ${menu} beside ${button}`);
			assert.ok(offMiddle <= 1, `the tick is ${offMiddle}px off`);
			// Pi's room between paragraphs stays out of a drawing.
			assert.ok(underLabel < 30, `its note stands ${underLabel}px under it`);
			assert.equal(cut, 0, "no fact is cut short");
		},
	);

	it("on a phone: 36 high, 44 to a finger", { skip: BROWSER_SKIP, timeout: 45_000 }, async () => {
		const { button, field, menu, chip, overButton, wide, offMiddle, uneven } = await look("phone", PHONE);
		assert.deepEqual([button, field, menu, chip], [36, 36, 36, 36]);
		assert.ok(overButton, "a finger just over the button is on it");
		assert.ok(offMiddle <= 1, `the tick is ${offMiddle}px off`);
		assert.ok(uneven < 1, `the words on the buttons are ${uneven}px apart`);
		assert.equal(wide, false, "nothing is wider than the screen");
	});
});
