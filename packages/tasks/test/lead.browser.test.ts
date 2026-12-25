// A whole job from the project's conversation alone, as a person does it: say what is wanted, correct it while it is
// worked on, answer what pieces ask, see the result with its pictures, and nothing of what the conversation does by itself. On a desktop and on a phone. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TASKS_SHOTS=<folder>
// and TASKS_BESIDE=studio as in browser.test.ts.
process.env.TASKS_LOOK_MS = "3600000";
process.env.TASKS_GATHER_MS = "4000";

import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { DetailLevel } from "../../studio/detail.ts";
import { faults } from "./faults.ts";
import { type Call, pause, pluginsWith, stepIn, world } from "./world.ts";

const BESIDE = (process.env.TASKS_BESIDE ?? "studio").split(",").filter((name) => name !== "");
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const SAID = [
	"I'm on it: Apple Pay first, and how parcels are sent beside it. The gift card waits for your design.",
	"Prices will be in euro.",
	"It asks something only you can say.",
	"Good, it goes on with DHL.",
	"Apple Pay is in the cart now: two taps, and no card number to type.",
];

describe("a job from the conversation alone", { concurrency: 2 }, () => {
	for (const [where, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const satisfies readonly (readonly [string, Viewport])[])
		it(
			`is begun, corrected, answered, seen and tidied up on a ${where}`,
			{ skip: BROWSER_SKIP, timeout: 110_000 },
			async (t) => {
				const page = await openPage(
					{
						plugins: pluginsWith(BESIDE),
						as: owner,
						viewport,
						colorScheme: viewport === PHONE ? "light" : "dark",
					},
					context,
				);
				const { browser, server } = page;
				const w = await world([], { server, owner: page.as });
				let open = true;
				const close = async () => {
					if (!open) return;
					open = false;
					await page.close(context);
					await w.close();
				};
				t.signal.addEventListener("abort", () => void close());
				const shot = async (name: string) => {
					if (process.env.TASKS_SHOTS === undefined) return;
					await pause(900);
					await browser.screenshot(join(process.env.TASKS_SHOTS, `lead-${name}-${where}.png`));
				};
				/** To the newest there is, as a person gets there. */
				const end = async () => {
					await pause(300);
					await browser.evaluate(`document.querySelector("[data-transcript-to-end][data-shown] button")?.click()`);
					await pause(300);
				};
				/** Says it as a person does, and what the conversation's agent then does. */
				const type = async (text: string, ...calls: readonly Call[]) => {
					await w.idle(shop.conversation);
					const came = await w.leave("Shop", ...calls);
					// A person reads the answer first: in the very moment a run ends, words and a press on Send can be lost.
					await pause(800);
					await browser.type("[data-coding-session] [data-message]", text);
					await browser.wait(
						`document.querySelector("[data-coding-session] [data-message]").textContent === ${JSON.stringify(text)}`,
					);
					await browser.click("[data-coding-session] [data-composer-send]");
					return came();
				};
				const lead = await w.model("Lead", [
					...SAID.flatMap((text) => [stepIn(w.top), text]),
					// Its wake-up, which ends without a word; then the rest.
					stepIn(w.top),
					...Array.from({ length: 10 }, () => [stepIn(w.top), "It asks you for a test label."]).flat(),
				]);
				const pieces = await w.model("Pieces", Array.from({ length: 30 }, () => [stepIn(w.top), "Fine."]).flat());
				const shop = await w.project("Shop", lead);
				const model = { provider: pieces.provider, model: pieces.model };
				try {
					// What the pictures show, before and after.
					await page.open(`/at/w/${shop.workspace}?app=${CodingApp}`);
					await browser.wait(there("[data-tung-home] [data-message]"));
					await browser.screenshot(join(w.top, "before.png"));

					const wait = "Until your design is there";
					// At work until it has been spoken to, however slow the machine is.
					const spoken = join(w.top, "spoken");
					const working = `until [ -e "${spoken}" ]; do sleep 0.1; done`;
					const pay = await w.leave(
						"Add Apple Pay",
						["bash", { command: working }],
						["need", { question: "Show prices in euro or in dollars at first?", options: ["Euro", "Dollars"] }],
					);
					const ship = await w.leave(
						"Send parcels",
						["bash", { command: working }],
						["need", { question: "Which carrier takes the parcels, and does it have to track them?" }],
					);
					const begun = await w.leave("Shop", [
						"start",
						{
							pieces: [
								{ title: "Add Apple Pay", brief: "Over the card form.", model },
								{ title: "Send parcels", brief: "Labels.", model },
								{ title: "Draw the gift card", brief: "By the design.", wait, model },
							],
						},
					]);
					await browser.type(
						"[data-tung-home] [data-message]",
						"People should pay with their phone, and get a parcel",
					);
					await browser.click("[data-tung-home] [data-composer-send]");
					await begun();
					await browser.wait(says("I'm on it"));
					await browser.wait(`document.querySelectorAll("[data-tung-started] [data-tung-piece]").length === 3`);
					// One card each, a line high, which says by itself how it stands.
					await browser.wait(
						`[...document.querySelectorAll("[data-tung-started] [data-tung-piece]")].every((one) => one.getBoundingClientRect().height <= 48)`,
					);
					await shot("begun");

					// Said while it works, and read by it at once.
					const [told] = await type("Prices in euro please", ["tell", { task: 1, text: "Prices in euro." }]);
					assert.equal(told?.ok.how, "now");
					await writeFile(spoken, "");
					await pay();
					await ship();

					// Both ask: each a card of its own, with its answers, in the conversation.
					await browser.wait(`document.querySelectorAll("[data-tung-asked]").length === 2`);
					await browser.wait(there('[data-tung-asked="1"] [data-tung-option="Euro"]'));
					await browser.wait(there('[data-tung-asked="2"] [data-tung-decision-other]'));
					assert.equal(
						await browser.evaluate(`document.querySelectorAll('[data-tung-option="Euro"]').length`),
						1,
						"asked once",
					);
					await w.idle(shop.conversation);
					// Their turns ended with the questions: what comes now begins the next.
					for (const { session } of await shop.tasks()) if (session !== null) await w.idle(session);
					await shot("asked");
					await w.leave("Send parcels", ["bash", { command: "sleep 90" }]);
					const decision = (await shop.held(async (held) => held.decisions.value)).find(
						(one: { readonly task: number }) => one.task === 2,
					).id;
					await type("DHL, and yes", ["decide", { decision, answer: "DHL, with tracking." }]);
					await browser.wait(there('[data-tung-asked="2"] [data-tung-decided]'));

					// A press answers the other, and what comes of it is shown.
					await browser.screenshot(join(w.top, "after.png"));
					const pictures = [{ path: join(w.top, "after.png"), before: join(w.top, "before.png") }];
					await w.leave("Add Apple Pay", ["finish", { note: "Apple Pay is in the cart.", pictures }]);
					// Told of it, the conversation looks at them itself, and shows them with its answer.
					await w.leave("Shop", ["look", { task: 1 }], ["show", { tasks: [1] }]);
					await browser.evaluate(
						`document.querySelector('[data-tung-asked="1"] [data-tung-option="Euro"]').click()`,
					);
					await browser.wait(`document.querySelectorAll('[data-tung-picture=""] img').length === 2`);
					// The first card changed in place, and is still the only one of its piece.
					assert.equal(
						await browser.evaluate(
							`document.querySelectorAll('[data-tung-started] [data-tung-piece="1"]').length`,
						),
						1,
					);
					await browser.wait(says("two taps"));
					await shot("pictures");
					const high = await browser.evaluate<number>(
						`Math.max(...[...document.querySelectorAll("[data-tung-picture] img")].map((one) => one.getBoundingClientRect().height))`,
					);
					assert.ok(high <= viewport.height * 0.36, `a picture is ${high} high`);
					await browser.click('[data-tung-pictures] figure:last-of-type [data-tung-picture=""]');
					await browser.wait(there("[data-tung-viewer] img"));
					await shot("picture");
					await browser.escape();
					await browser.wait(`!${there("[data-tung-viewer] img")}`);

					// By itself, with nothing to tell: nothing of it is seen, from its first moment to its last.
					await w.idle(shop.conversation);
					await end();
					// The page is behind: the last answer's foot comes after its turn, and Pi's list follows its end once the
					// last key or press has settled, which a busy machine draws out.
					await browser.wait(
						`(() => { const list = document.querySelector("[data-transcript-scroller]"); const last = [...list.querySelectorAll("[data-row-key]")].filter((row) => row.getBoundingClientRect().height > 0).at(-1); return last.querySelector("[data-transcript-answer-foot]") !== null && list.scrollHeight - list.clientHeight - list.scrollTop < 1; })()`,
					);
					const seen = () =>
						browser.evaluate<string>(
							`(() => { const list = document.querySelector("[data-transcript-scroller]"); return [list.scrollTop, list.scrollHeight, [...list.querySelectorAll("[data-row-key]")].filter((row) => row.getBoundingClientRect().height > 0).length].join(); })()`,
						);
					const answered = () =>
						w.asServer(async (ctx) => {
							const [facts] = await (await ctx.get(Things, {})).factsOf({ rows: [shop.conversation] }, ctx);
							return (facts?.summary as { answeredAt: number } | undefined)?.answeredAt;
						});
					// What came last has settled, and the list is at its very end: a little short of it Pi counts as there, and
					// the next row takes it on.
					for (let [last, same] = ["", 0]; same < 4; await pause(250)) {
						const now = await seen();
						same = now === last ? same + 1 : 0;
						last = now;
						if (same === 0)
							await browser.evaluate(
								`(() => { const list = document.querySelector("[data-transcript-scroller]"); list.scrollTop = list.scrollHeight; })()`,
							);
					}
					const [before, read] = [await seen(), await answered()];
					await browser.evaluate(
						`(() => { const list = document.querySelector("[data-transcript-scroller]"); const seen = window.moved = new Set(); const look = () => { seen.add([list.scrollTop, list.scrollHeight].join()); requestAnimationFrame(look); }; look(); })()`,
					);
					await w.leave(
						"Shop",
						["bash", { command: "sleep 2" }],
						["wake", { minutes: 25, why: "The parcels should be there", quiet: true }],
					);
					await shop.crew((crew, ctx) =>
						crew.wake({ at: Date.now() - 1_000, after: [], why: "Look at the parcels" }, ctx),
					);
					await shop.tick();
					await browser.wait(there("[data-tung-woke]"));
					await pause(1_000);
					await shot("wakes");
					await w.idle(shop.conversation);
					await pause(500);
					assert.equal(await seen(), before, "no row, no gap, and the scroll where it was");
					assert.equal(await browser.evaluate("window.moved.size"), 1, "nor did it move meanwhile");
					assert.equal(await answered(), read, "nothing to read");
					await shot("woke");

					// A request of Pi's own in a piece's session is answered here too.
					await w.leave("Send parcels", [
						"pi__things__workspace__ask",
						{ question: "May I order a test label? It costs 4 euro.", choices: ["Yes", "No"] },
					]);
					await shop.crew((crew, ctx) =>
						crew.tell(
							{ workspace: shop.workspace, task: 2, text: "Try one label.", by: null, when: "instead" },
							ctx,
						),
					);
					await shop.piece(2, "needs");
					await end();
					await browser.wait(says("May I order a test label?"));
					await w.idle(shop.conversation);
					await shot("request");
					const went = await w.leave("Send parcels", ["finish", { note: "The label came." }]);
					await browser.click("[data-tung-asked] [role=radio]");
					await browser.evaluate(
						`[...document.querySelectorAll("[data-tung-asked] button")].find((one) => one.textContent === "Submit").click()`,
					);
					assert.equal((await went())[0]?.ok.done, true, "it goes on with the answer");
					await browser.wait(`!${says("May I order a test label?")}`);

					// The project's page says what waits and why, and when it looks again.
					await page.open(`/at/w/${shop.workspace}?app=${CodingApp}`);
					await browser.wait(there("[data-tung-home] [data-tung-next-look]"));
					await browser.click("[data-tung-looks] summary");
					await browser.wait(says("Look at the parcels"));
					await browser.wait(says(wait));
					await shot("home");
					// With Pi's Detail level high the chat has all of it, a line each.
					await w.asOwner(async (ctx) => {
						const mine = await ctx.get(MyPreferences, { key: DetailLevel.name });
						await mine.set({ version: DetailLevel.version, value: 3 }, ctx);
					});
					await page.open(`/at/w/${shop.conversation}?app=${CodingApp}`);
					await browser.wait(`document.querySelector("[data-tung-woke]")?.getBoundingClientRect().height > 10`);
					await end();
					await shot("detail");
					await page.open(`/at/w/${shop.workspace}?app=${CodingApp}`);
					await browser.wait(there("[data-tung-home-settings]"));
					await browser.click("[data-tung-home-settings]");
					await browser.wait(there("[data-tung-work-settings]"));
					assert.equal(await browser.evaluate(says("At once")), false);
					await shot("settings");
					assert.equal(
						await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"),
						true,
						"nothing runs off the screen",
					);
					assert.deepEqual(browser.errors, []);
					assert.deepEqual(faults(server.errors), []);
				} catch (error) {
					await shot("failed");
					console.log(browser.errors, server.errors);
					throw error;
				} finally {
					await close();
				}
			},
		);
});
