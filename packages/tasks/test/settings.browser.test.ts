// The settings of a project's work, found where Pi keeps every setting: from the project's row in the sidebar, whatever the
// project opens with, and the same ones as behind the gear of its home. On a desktop and on a phone. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TASKS_SHOTS=<folder> and TASKS_BESIDE=studio as in browser.test.ts.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	DESKTOP,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.TASKS_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const HOME = "[data-tung-home]";
const FORM = "[data-tung-work-settings]";
const ASKS = `${FORM} [data-tung-asks-first][role=switch], ${FORM} [data-tung-asks-first] [role=switch]`;
const isOn = `document.querySelector(${JSON.stringify(ASKS)})?.getAttribute("aria-checked") === "true"`;

describe("the settings of a project's work", { concurrency: 2 }, () => {
	for (const [where, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const satisfies readonly (readonly [string, Viewport])[])
		it(`stand in Pi's own Settings, on a ${where}`, { skip: BROWSER_SKIP, timeout: 60_000 }, async () => {
			const page = await openPage(
				{
					plugins: [at("../"), at("../../worktrees/"), ...BESIDE, TEST_MODEL_PROVIDER],
					leaveOut: ["onboarding"],
					as: owner,
					viewport,
				},
				context,
			);
			const { browser, server } = page;
			const shot = async (name: string) => {
				if (process.env.TASKS_SHOTS === undefined) return;
				await new Promise((resolve) => setTimeout(resolve, 900));
				await browser.screenshot(join(process.env.TASKS_SHOTS, `${name}-${where}.png`));
			};
			try {
				const project = await server.host.root(async (ctx) => {
					const things = await ctx.get(Things, {});
					const by = { kind: "person", person: page.as.person } as const;
					const workspace = await things.pi({}, ctx);
					const made = { workspace, name: "Shop", input: { folder: "/tmp" }, by };
					return (await makeWorkspace(things, Project, made, ctx)).workspace;
				}, context);
				await page.open(`/?app=${CodingApp}`);
				const more = `[data-coding-item="${project}"] [data-coding-more]`;
				if (viewport.phone) await browser.click("[data-coding-rail-open]");
				// Where it is to stand: a press on what still slides in meets something else.
				await browser.settled(more);
				await new Promise((resolve) => setTimeout(resolve, 500));
				await browser.click(more);
				const names = `[...document.querySelectorAll("[data-coding-menu] a, [data-coding-menu] [role=menuitem], [data-coding-menu-sheet] a, [data-coding-menu-sheet] button")]`;
				await browser.wait(`${names}.some((one) => one.textContent.trim() === "Settings")`);
				await new Promise((resolve) => setTimeout(resolve, 500));
				await browser.evaluate(`${names}.find((one) => one.textContent.trim() === "Settings").click()`);
				const rows = `[...document.querySelectorAll("a, button")]`;
				await browser.wait(`${rows}.some((one) => one.textContent.trim() === "Work")`);
				await shot("pi-settings");
				await browser.evaluate(`${rows}.find((one) => one.textContent.trim() === "Work").click()`);
				await browser.wait(there(FORM));
				await shot("work-in-settings");
				assert.equal(await browser.evaluate(isOn), false);
				await browser.click(ASKS);
				await browser.wait(isOn);

				// Behind the gear of the home it is the same.
				await page.open(`/at/w/${project}?app=${CodingApp}`);
				await browser.wait(there(`${HOME} [data-message]`));
				await browser.click("[data-tung-home-settings]");
				await browser.wait(isOn);
				// However long what holds for all work is, its button stays whole under it.
				const field = "[data-tung-work-rules]";
				await browser.click(field);
				await browser.call("Input.insertText", { text: "Say what was tried and what came of it.\n".repeat(40) });
				const save = `[...document.querySelectorAll("${FORM} button")].find((one) => one.textContent === "Save")`;
				await browser.wait(`${save} !== undefined`);
				await browser.settled(field);
				await shot("work-long");
				const seen = await browser.evaluate(`(() => {
					const { left, bottom, width } = ${save}.getBoundingClientRect();
					return ${save}.contains(document.elementFromPoint(left + width / 2, bottom - 2));
				})()`);
				assert.ok(seen, "Save whole");
				assert.deepEqual(browser.errors, []);
			} finally {
				await page.close(context);
			}
		});
});
