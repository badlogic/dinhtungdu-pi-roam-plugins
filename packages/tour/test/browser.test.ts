// The tour as a person meets it: opened beside a session from its "+" menu, made at a press, walked through step by
// step, a comment on one, and what it says once files changed. On a desktop and on a phone. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TOUR_SHOTS=<folder> keeps screenshots, TOUR_BESIDE=studio runs it with other
// plugins on.
import assert from "node:assert/strict";
import { appendFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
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
import { FILES, located, shop, TOUR } from "./shop.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.TOUR_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));
const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const PANE = "[data-tung-tour]";
const shows = (state: string | number) => there(`[data-tung-tour="${state}"]`);
const FILES_SHOWN = `[...document.querySelectorAll("[data-tung-tour-file]")].map((file) => file.dataset.tungTourFile)`;
const GLANCES = `[...document.querySelectorAll("[data-tung-tour-step]")]`;
const ROW = `[...document.querySelectorAll("[data-coding-sidebar] a, [data-coding-drawer] a, [data-coding-rail] a")].find((a) => a.textContent.includes("Apple Pay"))`;
const OPENS = `${ROW} !== undefined`;
const ITEM = `(document.querySelector('[data-coding-add-item="tung.tour.pane"]') ?? [...document.querySelectorAll('[role="dialog"] button')].find((button) => button.textContent.startsWith("Tour")))`;
const TAB = `[...document.querySelectorAll("[data-coding-chip] :is([role=tab], button)")].find((tab) => tab.textContent.includes("Tour"))`;
const STEPS = [...TOUR.steps.map(({ title }) => title), "Everything else"];

for (const [where, viewport, colorScheme] of [
	["desktop", DESKTOP, "dark"],
	["phone", PHONE, "light"],
] as const)
	it(`walks a person through a change of ${FILES.length} files on a ${where}`, { skip: BROWSER_SKIP }, async () => {
		const { folder, remove } = await shop();
		const page = await openPage(
			{ plugins: [at("../"), ...BESIDE, TEST_MODEL_PROVIDER], as: owner, viewport, colorScheme },
			context,
		);
		const { browser, server } = page;
		const shot = async (name: string) => {
			if (process.env.TOUR_SHOTS === undefined) return;
			await new Promise((resolve) => setTimeout(resolve, 900));
			await browser.screenshot(join(process.env.TOUR_SHOTS, `${where}-${name}.png`));
		};
		/** The pane, from the session's "+" menu; Studio has it behind the session's name on a phone. */
		const fromMenu = async (first: boolean) => {
			await browser.wait(`${there("[data-coding-add]")} || ${there("[data-studio-title]")}`);
			const studio = !(await browser.evaluate(there("[data-coding-add]")));
			await browser.click(studio ? "[data-studio-title]" : "[data-coding-add]");
			await browser.wait(`(${ITEM} ?? null) !== null`);
			if (first) await shot("menu");
			await browser.evaluate(`${ITEM}.click()`);
		};
		try {
			await server.host.root(async (ctx) => {
				const things = await ctx.get(Things, {});
				const pi = await things.pi({}, ctx);
				const by = { kind: "person", person: page.as.person } as const;
				const provider = await testModelProvider(
					server,
					{ workspace: pi, by: page.as, script: [JSON.stringify(TOUR), "Two, because each wallet asks its own."] },
					context,
				);
				const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
				const input = { model, location: await located(ctx, pi, folder) };
				await makeWorkspace(things, SessionWorkspace, { workspace: pi, name: "Apple Pay", input, by }, ctx);
			}, context);

			// From Coding's sidebar into the session, then the pane from its "+" menu.
			await page.open(`/?app=${CodingApp}`);
			if (viewport.phone) {
				await browser.wait(`${there("[data-coding-rail-open]")} || ${OPENS}`);
				if (!(await browser.evaluate(OPENS))) await browser.click("[data-coding-rail-open]");
			}
			await browser.wait(OPENS);
			await browser.evaluate(`${ROW}.click()`);
			await browser.wait(there("[data-coding-session] [data-message]"));
			await fromMenu(true);
			await browser.wait(shows("none"));
			assert.equal(
				await browser.evaluate(`document.querySelector("[data-tung-tour-size]").dataset.tungTourSize`),
				`${FILES.length}`,
			);
			await shot("offer");

			await browser.click("[data-tung-tour-make]");
			await browser.wait(shows("overview"));
			assert.deepEqual(
				await browser.evaluate(`${GLANCES}.map((step) => step.querySelector("strong").textContent)`),
				STEPS,
			);
			await shot("overview");
			assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);

			// Through all of them with Next: every changed file comes by once.
			const seen: string[] = [];
			await browser.click("[data-tung-tour-next]");
			for (const [index, title] of STEPS.entries()) {
				await browser.wait(
					`${shows(index + 1)} && document.querySelector("${PANE} h2").textContent === ${JSON.stringify(title)}`,
				);
				seen.push(...(await browser.evaluate<string[]>(FILES_SHOWN)));
				if (index === 0)
					await browser.wait(
						`document.querySelector("[data-tung-tour-lines]")?.textContent.includes("cart.touch")`,
					);
				const next = await browser.box("[data-tung-tour-next]");
				assert.ok(
					next.y >= 0 && next.y + next.height <= viewport.height,
					`Next is in sight: ${JSON.stringify(next)}`,
				);
				if (index === 0 || index === STEPS.length - 1) await shot(`step-${index + 1}`);
				await browser.click("[data-tung-tour-next]");
			}
			assert.deepEqual(seen.sort(), FILES);
			await browser.wait(shows("overview"));

			// A step from the overview, back over the one before it, and with the browser's own Back.
			await browser.click('[data-tung-tour-step="3"]');
			await browser.wait(shows(3));
			await browser.click("[data-tung-tour-back]");
			await browser.wait(shows(2));
			if (viewport.phone) await browser.click("[data-tung-tour-next]");
			else await browser.back();
			await browser.wait(shows(3));
			await browser.reload();
			await browser.wait(shows(3));
			// The session's worker may have begun anew since: it still finds nothing changed.
			await browser.wait(`${there("[data-tung-tour-lines]")} && !${there("[data-tung-tour-stale]")}`);

			// A comment is kept while another step is looked at, and goes to the agent with the step's files.
			await browser.click("[data-tung-tour-say]");
			await browser.type("[data-tung-tour-comment] textarea", "Why two files for one button?");
			await shot("comment");
			await browser.click("[data-tung-tour-overview]");
			await browser.wait(shows("overview"));
			await browser.click('[data-tung-tour-step="3"]');
			await browser.wait(
				`document.querySelector("[data-tung-tour-comment] textarea")?.value === "Why two files for one button?"`,
			);
			await browser.click("[data-tung-tour-send]");
			await browser.wait(there("[data-tung-tour-sent]"));
			await shot("sent");
			if (viewport.phone) await browser.back();
			await browser.wait(says("This is about step 3 of the change's tour"));
			await browser.wait(says("src/ui/apple-button.tsx"));
			await shot("said");

			// Files changed since: it says so, and the new one has its place.
			await appendFile(join(folder, "src/cart/total.ts"), "// One more line.\n");
			await writeFile(join(folder, "src/new.ts"), "export const fresh = 1;\n");
			await browser.reload();
			if (viewport.phone) {
				// Its tab may be gone with the page, as the chat was in front.
				await browser.wait(there("[data-coding-session] [data-message]"));
				if (await browser.evaluate(`${TAB} !== undefined`)) await browser.evaluate(`${TAB}.click()`);
				else await fromMenu(false);
			}
			await browser.wait(there('[data-tung-tour-stale="2"]'));
			if (!(await browser.evaluate(shows("overview")))) await browser.click("[data-tung-tour-overview]");
			await browser.wait(shows("overview"));
			await shot("stale");
			await browser.click(`[data-tung-tour-step="${STEPS.length}"]`);
			await browser.wait(`${FILES_SHOWN}.includes("src/new.ts")`);
			await browser.click("[data-tung-tour-again]");
			await browser.wait(`${shows("overview")} && !${there("[data-tung-tour-stale]")}`);
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(server.errors, []);
		} finally {
			await page.close(context);
			await remove();
		}
	});
