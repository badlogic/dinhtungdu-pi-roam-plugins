// A decision as a person meets it in the project's chat: a card with its answers, talked about without deciding, found
// again when it is out of sight, answered with one press, folded to a line, changed; and the same one on the project's
// page and in the Inbox. On a desktop and on a phone. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// TASKS_SHOTS=<folder>, TASKS_BESIDE=studio (on by itself) and TASKS_SCHEME=light|dark as in the others.
process.env.TASKS_LOOK_MS = "3600000";
process.env.TASKS_GATHER_MS = "3000";

import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import type { Decision } from "../contract.ts";
import { REQUEST_CARD } from "../request.ts";
import { faults } from "./faults.ts";
import { pause, pluginsWith, stepIn, world } from "./world.ts";

const BESIDE = (process.env.TASKS_BESIDE ?? "studio").split(",").filter((name) => name !== "");
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
/** Whether any of it can be seen in the window. */
const inSight = (selector: string) =>
	`(() => { const { top, bottom } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return top >= 0 && bottom <= innerHeight; })()`;
const CARRIER =
	"Which carrier takes the parcels? DHL and UPS both print the label for you, the post office costs a third less but can't track.";
const LONG = Array.from(
	{ length: 12 },
	(_, nth) =>
		`${nth + 1}. UPS picks the parcels up at your door and follows each one on its way. That is worth it from about ten a day, or where what you send is dear.`,
)
	.join("\n\n")
	.concat("\n\nFor three a week the post office will do.");

describe("a decision in the chat", { concurrency: 2 }, () => {
	for (const [where, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const satisfies readonly (readonly [string, Viewport])[])
		it(
			`is talked about, found again, answered and changed on a ${where}`,
			{ skip: BROWSER_SKIP, timeout: 110_000 },
			async (t) => {
				const scheme = process.env.TASKS_SCHEME ?? (viewport === PHONE ? "light" : "dark");
				const page = await openPage(
					{ plugins: pluginsWith(BESIDE), as: owner, viewport, colorScheme: scheme as "light" | "dark" },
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
					await browser.screenshot(join(process.env.TASKS_SHOTS, `${name}-${where}-${scheme}.png`));
				};
				const card = (id: number) => `[data-coding-session] [data-tung-decision="${id}"]`;
				/** Presses it once it stands still: the list still moves to the last answer. */
				const press = async (selector: string) => {
					await browser.wait(there(selector));
					await browser.evaluate(`(async () => {
						let [last, same] = ["", 0];
						for (let frames = 0; same < 20 && frames < 300; frames++) {
							await new Promise((done) => requestAnimationFrame(done));
							const { top, height } = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect() ?? {};
							same = last === top + " " + height ? same + 1 : 0;
							last = top + " " + height;
						}
					})()`);
					await browser.click(selector);
				};
				const all = () => shop.held(async (held) => held.decisions.value as readonly Decision[]);
				const lead = await w.model("Lead", [
					stepIn(w.top),
					"Parcels are the last thing before the shop can open.",
					// The news of the piece's question.
					stepIn(w.top),
					"Two things for you to decide.",
					stepIn(w.top),
					LONG,
					...Array.from({ length: 10 }, () => [stepIn(w.top), "Good, so it is."]).flat(),
				]);
				const pieces = await w.model("Pieces", Array.from({ length: 30 }, () => [stepIn(w.top), "Fine."]).flat());
				const shop = await w.project("Shop", lead);
				const model = { provider: pieces.provider, model: pieces.model };
				try {
					await page.open(`/at/w/${shop.workspace}?app=${CodingApp}`);
					await browser.wait(there("[data-tung-home] [data-message]"));
					const asks = await w.leave("Add Apple Pay", [
						"need",
						{
							question: "Show prices in euro or in dollars at first?",
							options: ["Euro", "Dollars"],
							because: "nine of ten visitors are here",
						},
					]);
					await w.leave(
						"Shop",
						["start", { pieces: [{ title: "Add Apple Pay", brief: "Over the card form.", model }] }],
						[
							"need",
							{
								question: CARRIER,
								options: ["DHL", "UPS", "The post office"],
								because: "your account there is set up, and it tracks",
								unanswered: "the shop opens without parcels, for pick-up only.",
							},
						],
					);
					await browser.type("[data-tung-home] [data-message]", "Get the shop ready to open");
					await browser.click("[data-tung-home] [data-composer-send]");

					// The conversation's own, by the request Pi puts there: its card and nothing of Pi's beside it.
					await browser.wait(there(card(1)));
					await browser.wait(there(`${card(1)} [data-tung-option="DHL"]`));
					await asks();
					await browser.wait(there(card(2)));
					await browser.wait(says("Two things for you to decide."));
					assert.equal(
						await browser.evaluate(
							`[...document.querySelectorAll("[data-coding-session] *")].filter((one) => one.children.length === 0 && one.textContent.startsWith("Which carrier takes")).length`,
						),
						1,
						"asked once",
					);
					// Pi's own card around it shows nothing: ours is no card in a card.
					assert.deepEqual(
						await browser.evaluate(`(() => {
							const entry = document.querySelector('[data-transcript-entry="${REQUEST_CARD}"]:has([data-tung-asks])');
							const around = [];
							for (let at = entry?.querySelector("[data-tung-asks]"); at && at !== entry; at = at.parentElement) {
								const { borderTopWidth, paddingTop, backgroundColor } = getComputedStyle(at);
								around.push([borderTopWidth, paddingTop, backgroundColor].join());
								for (const beside of at.parentElement.children) if (beside !== at && beside.checkVisibility()) around.push(beside.textContent);
							}
							return [...new Set(around)];
						})()`),
						["0px,0px,rgba(0, 0, 0, 0)"],
					);
					await shot("open");
					const high = await browser.evaluate<number>(
						`Math.min(...[...document.querySelectorAll('${card(1)} [data-tung-option]')].map((one) => one.getBoundingClientRect().height))`,
					);
					assert.ok(high >= (viewport === PHONE ? 36 : 28), `an answer is ${high} high`);
					assert.equal(
						await browser.evaluate(`document.querySelector('${card(1)} [data-tung-option]').dataset.tungOption`),
						"DHL",
						"the recommended one first",
					);

					// Asked about, it stays open; and once out of sight there is a way back to it, the oldest first.
					await w.idle(shop.conversation);
					await browser.type("[data-coding-session] [data-message]", "What does UPS do better?");
					await browser.click("[data-coding-session] [data-composer-send]");
					await browser.wait(says("the post office will do"));
					await w.idle(shop.conversation);
					await pause(300);
					await browser.evaluate(`document.querySelector("[data-transcript-to-end]")?.click()`);
					await browser.wait(there('[data-tung-way-back="1"]'));
					await shot("way-back");
					assert.equal(await browser.evaluate(inSight(card(1))).catch(() => false), false);
					await press("[data-tung-way-back]");
					await browser.wait(`${there(card(1))} && ${inSight(card(1))}`);
					await browser.wait(`!${there('[data-tung-way-back="1"]')}`);

					// Loaded anew, with the card further back: the same way.
					const chat = `/at/w/${shop.conversation}?app=${CodingApp}`;
					await page.open(chat);
					await browser.wait(says("the post office will do"));
					await press("[data-tung-way-back]");
					await browser.wait(`${there(card(1))} && ${inSight(card(1))}`);

					// "Something else" is the message field, and the conversation knows what is meant.
					await press(`${card(1)} [data-tung-decision-other]`);
					await browser.wait(`document.activeElement?.closest("[data-message]") !== null`);
					await w.eventually("which one is meant", async () => (await all())[0]?.else === true);

					// The project's page says how many there are, once, with the same cards.
					await page.open(`/at/w/${shop.workspace}?app=${CodingApp}`);
					await browser.wait(there('[data-tung-decisions="2"]'));
					await browser.wait(says("2 decisions"));
					assert.deepEqual(
						await browser.evaluate(
							`[...document.querySelectorAll("[data-tung-home] [data-tung-decision]")].map((one) => one.dataset.tungDecision)`,
						),
						["1", "2"],
						"the oldest first",
					);
					assert.equal(await browser.evaluate(there('[data-tung-group="needs"]')), false, "said once");
					await shot("home");
					if (viewport === PHONE) {
						await browser.size({ ...PHONE, width: 420 });
						await shot("home-420");
						await browser.size(PHONE);
					}

					// One press: it folds at once, and the piece goes on with it.
					await page.open(chat);
					await browser.wait(says("the post office will do"));
					await press("[data-tung-way-back]");
					await browser.wait(there(`${card(1)} [data-tung-option="DHL"]`));
					await press(`${card(1)} [data-tung-option="DHL"]`);
					await browser.wait(there('[data-tung-decided="1"]'));
					await w.eventually("answered", async () => (await all())[0]?.state === "answered");
					await press(`${card(2)} [data-tung-option="Euro"]`);
					await browser.wait(there('[data-tung-decided="2"]'));
					await w.eventually("both answered", async () => (await all())[1]?.state === "answered");
					await browser.wait(`document.querySelectorAll("[data-tung-decision-change]").length === 2`);
					await shot("folded");
					const lines = await browser.evaluate<number[]>(
						`[...document.querySelectorAll("[data-tung-decided]")].map((one) => one.getBoundingClientRect().height)`,
					);
					assert.deepEqual(lines, [28, 28], "one line each");
					const over = await browser.evaluate<number>(
						`Math.max(...[...document.querySelectorAll("[data-tung-decision-change]")].map((one) => { const words = document.createRange(); words.selectNodeContents(one); return words.getBoundingClientRect().right; }))`,
					);
					const edge = await browser.evaluate<number>(
						`document.querySelector("[data-coding-session] [data-composer-field]").getBoundingClientRect().right`,
					);
					assert.ok(over <= edge, `Change ends at ${over}, the field at ${edge}`);
					assert.equal(
						await browser.evaluate(
							`Math.max(0, ...[...document.querySelectorAll('[data-transcript-entry="tung.tasks.decided"]')].map((one) => one.closest("[data-row-key]").getBoundingClientRect().height))`,
						),
						0,
						"what was pressed stands on its line alone",
					);

					// Changed while nothing was built on it.
					await press('[data-tung-decided="2"] [data-tung-decision-change]');
					await browser.wait(there(`${card(2)} [data-tung-option="Euro"][disabled]`));
					await shot("change");
					await press(`${card(2)} [data-tung-option="Dollars"]`);
					await w.eventually("changed", async () => (await all())[1]?.answer === "Dollars");
					await browser.wait(`document.querySelector('[data-tung-decided="2"]')?.textContent.includes("Dollars")`);

					// In the session that asked, the same line; and in the Inbox one more, answered there.
					const piece = (await shop.tasks())[0]?.session as WorkspaceId;
					await w.idle(piece);
					await w.leave("Add Apple Pay", [
						"need",
						{
							question: "May it take cards from outside Europe?",
							options: ["Yes", "Not yet"],
							because: "fees are high",
						},
					]);
					await shop.lead(["tell", { task: 1, text: "Cards next." }]);
					await w.eventually("a third", async () => (await all())[2]?.request !== undefined);
					await page.open(`/at/w/${piece}?app=${CodingApp}`);
					await browser.wait(there('[data-tung-decided="2"]'));
					await browser.wait(there(`${card(3)} [data-tung-option]`));
					await shot("piece");
					await page.open(`/-/~inbox?app=${CodingApp}`);
					await browser.wait(there("[data-coding-inbox-row]"));
					// The list is read anew while the last answers come in: a press that met it so is made again.
					const form = there("[data-tung-decision-form]");
					for (let tries = 0; tries < 6 && !(await browser.evaluate(form)); tries++) {
						await press("[data-coding-inbox-row]");
						await pause(700);
					}
					await shot("inbox");
					await press('[data-tung-decision-form] [data-tung-option="Not yet"]');
					await w.eventually("answered in the Inbox", async () => (await all())[2]?.answer === "Not yet");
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
