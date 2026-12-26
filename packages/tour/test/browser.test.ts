// The tour as a person meets it: opened beside a session from its "+" menu, made at a press, walked through step by
// step, a comment on one, and what it says once files changed. On a desktop and on a phone. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; `world.ts` says how it is seen.
import assert from "node:assert/strict";
import { appendFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { BROWSER_SKIP, DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { faults } from "./faults.ts";
import { FILES, shop, TOUR } from "./shop.ts";
import { opened, says, shows, there } from "./world.ts";

const PANE = "[data-tung-tour]";
const FILES_SHOWN = `[...document.querySelectorAll("[data-tung-tour-file]")].map((file) => file.dataset.tungTourFile)`;
const GLANCES = `[...document.querySelectorAll("[data-tung-tour-step]")]`;
const STEPS = [...TOUR.steps.map(({ title }) => title), "Everything else"];

for (const [where, viewport, colorScheme] of [
	["desktop", DESKTOP, "dark"],
	["phone", PHONE, "light"],
] as const)
	it(`walks a person through a change of ${FILES.length} files on a ${where}`, { skip: BROWSER_SKIP }, async () => {
		const { folder, remove } = await shop();
		const world = await opened({
			name: where,
			folder,
			script: [JSON.stringify(TOUR), "Two, because each wallet asks its own."],
			viewport,
			colorScheme,
		}).catch(async (error) => {
			await remove();
			throw error;
		});
		const { browser, server, shot } = world;
		try {
			await world.fromMenu(() => shot("menu"));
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
			// Text on text, icon under number.
			const [words, icon] = await browser.evaluate<[number, number]>(`(() => {
				const again = document.querySelector("[data-tung-tour-again]"), step = document.querySelector("[data-tung-tour-step]");
				const text = document.createRange();
				const walker = document.createTreeWalker(again, NodeFilter.SHOW_TEXT);
				text.selectNodeContents(walker.nextNode());
				const middle = (part) => { const r = part.getBoundingClientRect(); return r.left + r.width / 2; };
				return [text.getBoundingClientRect().left - step.querySelector("strong").getBoundingClientRect().left, middle(again.querySelector("svg")) - middle(step.firstElementChild)];
			})()`);
			assert.ok(Math.abs(words) <= 1 && Math.abs(icon) <= 1, `off by ${words} and ${icon}`);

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
			assert.equal(
				await browser.evaluate(`document.querySelector("[data-tung-tour-next]").textContent`),
				"Start again",
			);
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
			assert.equal(
				await browser.evaluate(`document.querySelector("[data-tung-tour-next]").textContent`),
				"Continue with step 4",
			);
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
			await world.anew();
			if (!(await browser.evaluate(shows("overview")))) await browser.click("[data-tung-tour-overview]");
			await browser.wait(there('[data-tung-tour-stale="2"]'));
			await shot("stale");
			await browser.click(`[data-tung-tour-step="${STEPS.length}"]`);
			await browser.wait(`${FILES_SHOWN}.includes("src/new.ts")`);
			await browser.click("[data-tung-tour-overview]");
			await browser.click("[data-tung-tour-again]");
			await browser.wait(`${shows("overview")} && !${there("[data-tung-tour-stale]")}`);
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(faults(server.errors), []);
		} finally {
			await world.close();
			await remove();
		}
	});
