// How the tour looks with what is awkward in it (`long.ts`), at the widths of two phones and on a desktop: nothing is
// cut off or wider than the screen, what belongs on one line is on it, and a keyboard hides nothing of a comment.
// Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; `world.ts` says how it is seen.
import assert from "node:assert/strict";
import { appendFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "node:test";
import { BROWSER_SKIP, DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { LONG, longShop } from "./long.ts";
import { opened, shows, there } from "./world.ts";

const PANE = "[data-tung-tour]";
/** What reaches past the pane's sides, or holds more than it shows of its width; a place's line may be cut. */
const TOO_WIDE = `(() => {
	const pane = document.querySelector("${PANE}").getBoundingClientRect();
	const page = document.documentElement.scrollWidth > innerWidth || pane.left < 0 || pane.right > innerWidth ? ["the page"] : [];
	return page.concat([...document.querySelectorAll("${PANE} *")].flatMap((part) => {
		const { left, right, width } = part.getBoundingClientRect();
		if (width === 0 || part.closest('[data-kind="place"], svg')) return [];
		const over = left < pane.left - 1 || right > pane.right + 1 || (getComputedStyle(part).display !== "inline" && part.scrollWidth > part.clientWidth + 1);
		return over ? [part.className + ": " + part.textContent.slice(0, 40)] : [];
	}));
})()`;
/** How far the middles of two parts are apart, up or down. */
const apart = (one: string, other: string) =>
	`(() => { const middle = (at) => { const r = document.querySelector(at).getBoundingClientRect(); return r.top + r.height / 2; }; return Math.abs(middle(${JSON.stringify(one)}) - middle(${JSON.stringify(other)})); })()`;
const LONG_REASON = "overloaded_error/request_id=req_011CSHoEeqs5C35K2UUqR7Fy ".repeat(8);
const WORDS =
	"Why does it wait for twenty-five seconds? Apple's sheet closes by itself after thirty, and the bank often needs longer than that.\nSay it in the text above the button, too.";

/** The first two hold what is tested; the others are for the eye, with the screenshots. */
const SCREENS = [
	["390-dark", PHONE, "dark"],
	["desktop-light", DESKTOP, "light"],
	["420-light", { ...PHONE, width: 420, height: 912 }, "light"],
	["desktop-dark", DESKTOP, "dark"],
] as const;

describe("looks", { concurrency: 2 }, () => {
	for (const [name, viewport, colorScheme] of SCREENS.slice(0, process.env.TOUR_SHOTS === undefined ? 2 : 4)) {
		it(`shows a long tour whole at ${name}`, { skip: BROWSER_SKIP }, async () => {
			const { folder, slow, remove } = await longShop();
			const script = [JSON.stringify(LONG), "Fine."];
			const world = await opened({ name: `long-${name}`, folder, script, viewport, colorScheme }).catch(
				async (error) => {
					await remove();
					throw error;
				},
			);
			const { browser, shot } = world;
			const fits = async (what: string) => assert.deepEqual(await browser.evaluate(TOO_WIDE), [], what);
			try {
				await world.fromMenu();
				await browser.wait(shows("none"));
				await fits("before one is made");
				await shot("1-offer");

				// Nothing moves as it begins: the button stays where the thumb is.
				const make = await browser.box("[data-tung-tour-make]");
				const goOn = await slow();
				await browser.click("[data-tung-tour-make]");
				await browser.wait(shows("making"));
				const making = await browser.box("[data-tung-tour-make]");
				await shot("3-making");
				await goOn();
				assert.ok(Math.abs(making.y - make.y) <= 1, `the button is at ${making.y}, and was at ${make.y}`);

				await browser.wait(shows("overview"));
				await fits("the overview");
				await shot("4-overview");
				const glance = await browser.box('[data-tung-tour-step="1"]');
				assert.ok(glance.height < 140, `a step takes ${glance.height} of the overview`);

				await browser.click("[data-tung-tour-next]");
				await browser.wait(there("[data-tung-tour-lines] [data-kind=add]"));
				await fits("a step");
				await shot("5-step");
				// The page's margin and no more, whatever the pane stands in.
				if (viewport.phone) assert.equal((await browser.box(`${PANE} h2`)).x, 16);
				assert.ok(
					(await browser.evaluate<number>(
						apart("[data-tung-tour-overview]", "[data-tung-tour] header > :nth-child(2)"),
					)) < 1,
				);
				assert.ok((await browser.evaluate<number>(apart("[data-tung-tour-back]", "[data-tung-tour-next]"))) < 1);
				assert.ok((await browser.evaluate<number>(apart("[data-tung-tour-say]", "[data-tung-tour-next]"))) < 1);
				// A long file's name stays over its lines.
				const file = '[data-tung-tour-file="src/cart.ts"]';
				await browser.wait(there(`${file} [data-kind=add]`));
				await browser.evaluate(
					`(() => { const lines = document.querySelector('${file} [data-tung-tour-lines]'); lines.lastElementChild.lastElementChild.scrollIntoView({ block: "start" }); })()`,
				);
				await shot("6-files");
				const [head, top] = [await browser.box(`${file} > button`), await browser.box(`${PANE} header`)];
				assert.ok(
					Math.abs(head.y - (top.y + top.height)) <= 2,
					`its name is at ${head.y}, not ${top.y + top.height}`,
				);
				await browser.evaluate(`document.querySelector("[data-tung-tour-changes]").scrollIntoView()`);
				await shot("6-files-end");

				await browser.click("[data-tung-tour-say]");
				await shot("7-comment-empty");
				await browser.type("[data-tung-tour-comment] textarea", WORDS);
				await fits("a comment");
				await shot("8-comment");
				if (viewport.phone) {
					const rests = await browser.box("[data-tung-tour-send]");
					await browser.size({ ...viewport, height: viewport.height - 336 });
					await fits("with the keyboard up");
					// An iPhone keeps the page and brings the field above its keyboard: Send is there with it, and nothing under it.
					await browser.wait(
						`(() => { const box = (at) => document.querySelector("[data-tung-tour-comment] " + at).getBoundingClientRect(); const [field, send] = [box("textarea"), box("[data-tung-tour-send]")]; return send.top >= field.top - 1 && send.bottom <= field.bottom + 1; })()`,
					);
					const field = await browser.box("[data-tung-tour-comment] textarea");
					assert.ok(field.height < 200 && field.y > 0, `the field is ${field.height} high at ${field.y}`);
					await shot("9-keyboard");
					await browser.size(viewport);
					await browser.wait(
						`document.querySelector("[data-tung-tour-send]").getBoundingClientRect().top === ${rests.y}`,
					);
				}
				const next = "[data-tung-tour-next]";
				await browser.click("[data-tung-tour-send]");
				await browser.wait(there("[data-tung-tour-sent]"));
				await shot("10-sent");
				// Said in place: the next step is still one press away, and says nothing of it.
				await browser.click(next);
				await browser.wait(`${shows(2)} && !${there("[data-tung-tour-sent]")}`);
				assert.equal(await browser.evaluate(`document.activeElement === document.querySelector("${next}")`), true);
				await shot("12-step-2");
				await browser.click("[data-tung-tour-overview]");
				await browser.wait(shows("overview"));
				assert.equal(
					await browser.evaluate(`document.querySelector("${next}").textContent`),
					"Continue with step 3",
				);
				await shot("13-seen");

				await appendFile(join(folder, "src/cart.ts"), "// more\n");
				await world.anew();
				if (!(await browser.evaluate(shows("overview")))) await browser.click("[data-tung-tour-overview]");
				await browser.wait(there("[data-tung-tour-stale]"));
				await fits("files changed since");
				await shot("11-stale");
				assert.deepEqual(browser.errors, []);
			} finally {
				await world.close();
				await remove();
			}
		});

		it(`says why there is no tour at ${name}`, { skip: BROWSER_SKIP }, async () => {
			const { folder, git, remove } = await longShop();
			const world = await opened({ name: `none-${name}`, folder, script: ["no"], viewport, colorScheme }).catch(
				async (error) => {
					await remove();
					throw error;
				},
			);
			const { browser, shot } = world;
			try {
				await world.fromMenu();
				await browser.wait(shows("none"));
				await browser.click("[data-tung-tour-make]");
				await browser.wait(there("[data-tung-tour-problem=noSteps]"));
				assert.deepEqual(await browser.evaluate(TOO_WIDE), []);
				await shot("error");
				// A reason as long as they are kept, put into its place: the button stays in sight.
				await browser.evaluate(
					`(() => { const words = document.createTreeWalker(document.querySelector("[data-tung-tour-problem]"), NodeFilter.SHOW_TEXT).nextNode(); words.data = "No tour came of it. Try again. " + ${JSON.stringify(LONG_REASON)}; })()`,
				);
				assert.deepEqual(await browser.evaluate(TOO_WIDE), []);
				const make = await browser.box("[data-tung-tour-make]");
				assert.ok(make.y + make.height < viewport.height - 100, `the button is at ${make.y}`);
				await shot("error-long");
				await git("add", "-A");
				await git("stash");
				await world.anew();
				await browser.wait(shows("nothing"));
				await shot("nothing");
			} finally {
				await world.close();
				await remove();
			}
		});
	}
});
