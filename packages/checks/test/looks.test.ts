// Every state of the checks as it looks, with content as long as in real life: what a phone and a desktop show of it at
// first, and that nothing is wider than either. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// CHECKS_LOOKS=<folder> keeps a picture of each state in four sizes and themes, CHECKS_BESIDE=studio runs it with other
// plugins on.
import assert from "node:assert/strict";
import { rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
} from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, TEST_MODEL_PROVIDER } from "@earendil-works/pi-roam/v1/testing";
import type { Goal } from "../contract.ts";
import { Keeper } from "../keeper.ts";
import { messages } from "../messages.ts";
import { ChecksStore } from "../store.ts";
import { at, sessionIn, shop } from "./shop.ts";

const BESIDE = (process.env.CHECKS_BESIDE?.split(",") ?? []).filter((n) => n !== "").map((n) => at(`../../${n}/`));
const there = (s: string) => `document.querySelector(${JSON.stringify(s)}) !== null`;
const LOOKS = process.env.CHECKS_LOOKS;
const ALL = [
	["390-light", { ...PHONE, width: 390 }, "light"],
	["420-dark", { ...PHONE, width: 420 }, "dark"],
	["desk-light", DESKTOP, "light"],
	["desk-dark", DESKTOP, "dark"],
] as const;
const SIZES = LOOKS === undefined ? [ALL[0], ALL[2]] : ALL;
const LONG = `total=$(cat total.txt)
[ "$total" = 3 ] && { echo "the total is right"; exit 0; }
[ "$total" = slow ] && { echo "collecting"; sleep 30; exit 0; }
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22; do echo "✔ adds item $i to the cart and keeps the discount it had ($i.4\${i}ms)"; done
echo "✖ shows the total with tax for a cart of three items from two countries (12.418ms)"
echo "  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:"
echo ""
echo "  2 !== 3"
echo ""
for i in 1 2 3 4 5 6; do echo "      at TestContext.<anonymous> (file:///Users/ann/workspace/shop/packages/cart/test/total-with-tax.test.ts:$i\${i}8:14)"; done
echo "ℹ tests 23"; echo "ℹ pass 22"; echo "ℹ fail 1"; echo "expected 3, got $total"
exit 1
`;
const COMMANDS = [
	"npm run check",
	"npm run lint -- --max-warnings 0 --ext .ts,.tsx packages/cart/src packages/cart/test",
	"npm test",
];
const WISH =
	"The cart shows the total with tax for every country we ship to, and there is a test for each. The old total without tax is gone from the receipt, the mail and the monthly figures, and nothing else on the page moves when it changes.";

it(
	"shows every state whole on a phone and a desktop, and what matters of it first",
	{ skip: BROWSER_SKIP },
	async () => {
		const folder = await shop();
		const file = (name: string, text: string) => writeFile(join(folder.root, name), text);
		await file("test.sh", LONG);
		const page = await openPage(
			{ plugins: [at("../"), ...BESIDE, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP, colorScheme: "light" },
			context,
		);
		const { browser, server } = page;
		const wide: string[] = [];
		const count = (selector: string) =>
			browser.evaluate<number>(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
		try {
			const session = await sessionIn(server, page.as, folder.root, ["Done."]);
			const keep = <T>(does: (keeper: Reference<typeof Keeper>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
				server.host.root(async (ctx) => does(await ctx.get(Keeper, { session }), ctx), context);
			const goal = (change: Partial<Goal> | null) =>
				server.host.root(async (ctx) => {
					await (await ctx.get(ChecksStore, {})).putGoal(
						{
							session,
							goal:
								change === null
									? null
									: {
											text: WISH,
											rounds: 5,
											round: 2,
											over: "",
											why: null,
											failures: [],
											by: null,
											...change,
										},
						},
						ctx,
					);
				}, context);
			const shoot = async (
				name: string,
				ready?: string,
				{ press, holds }: { press?: string; holds?: (phone: boolean) => Promise<void> } = {},
			) => {
				for (const [size, viewport, scheme] of SIZES) {
					await browser.size(viewport);
					await browser.colorScheme(scheme);
					// A pane drawn anew for another size forgets what was open in it.
					await new Promise((r) => setTimeout(r, 300));
					if (press !== undefined && ready !== undefined && !(await browser.evaluate<boolean>(ready))) {
						await browser.wait(there(press));
						await browser.click(press);
					}
					if (ready !== undefined) await browser.wait(ready);
					if (LOOKS !== undefined) await new Promise((r) => setTimeout(r, 450));
					const over = await browser.evaluate<string>(
						`(() => { const w = innerWidth; const out = [...document.querySelectorAll("[data-tung-checks-pane] *, [data-tung-checks]")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > w + 1 || b.left < -1); }).map((e) => e.tagName + "." + e.className); return out.concat(document.documentElement.scrollWidth > w ? ["page"] : []).join(" "); })()`,
					);
					if (over !== "") wide.push(`${name}-${size}: ${over}`);
					await holds?.(viewport.phone);
					if (LOOKS !== undefined) await browser.screenshot(join(LOOKS, `${name}-${size}.png`));
				}
				await browser.size(DESKTOP);
			};
			/** The end of the pane, and on a phone the conversation with the mark. */
			const more = async (name: string) => {
				if (LOOKS === undefined) return;
				const tab = (words: string) =>
					browser.evaluate(
						`[...document.querySelectorAll("button, a, [role=tab]")].find((e) => e.textContent.trim() === "${words}" && e.getBoundingClientRect().height > 0)?.click()`,
					);
				const pics = async (which: string, sizes: readonly (typeof SIZES)[number][]) => {
					for (const [size, viewport, scheme] of sizes) {
						await browser.size(viewport);
						await browser.colorScheme(scheme);
						if (which === "chat") await tab("Chat");
						else
							await browser.evaluate(
								`[...document.querySelectorAll("[data-tung-checks-pane] *")].at(-1)?.scrollIntoView({ block: "end" })`,
							);
						await new Promise((r) => setTimeout(r, 500));
						await browser.screenshot(join(LOOKS ?? "", `${name}-${which}-${size}.png`));
						if (which === "chat") await tab("Proof");
					}
				};
				await pics("end", SIZES);
				await pics("chat", SIZES.slice(0, 2));
				await browser.size(DESKTOP);
			};
			const pane = there("[data-tung-checks-pane]");
			const standing = (s: string) => `${there(`[data-tung-checks-standing="${s}"]`)}`;
			await file("package.json", "{}");
			await page.open(`/at/w/${session}?app=${CodingApp}`);
			await browser.wait(there("[data-coding-add]"));
			await browser.click("[data-coding-add]");
			await browser.wait(there(`[data-coding-add-item="tung.checks.pane"]`));
			await browser.click(`[data-coding-add-item="tung.checks.pane"]`);
			await browser.wait(pane);
			await shoot("01-setup-none", there("[data-tung-checks-commands]"), { press: "[data-tung-checks-begin]" });
			await folder.git("checkout", "package.json");
			await keep((k, ctx) => k.propose({ commands: COMMANDS }, ctx));
			await shoot("02-proposed", there("[data-tung-checks-pane] [data-tung-checks-accept]"));
			await keep((k, ctx) => k.use({ commands: COMMANDS }, ctx));
			await shoot("03-unknown", standing("unknown"), {
				holds: async (phone) => {
					// The view's own room at both sides and none on top of it, whoever gives it.
					const pane = await browser.box(":has(> [data-tung-checks-standing])");
					const [left, right] = await browser.evaluate<[number, number]>(`(() => {
					const view = document.querySelector("[data-coding-view]:has([data-tung-checks-pane])") ?? document.body;
					const { left, right } = view.getBoundingClientRect();
					return [left, right];
				})()`);
					if (phone)
						assert.deepEqual([pane.x, pane.width], [16, (await browser.evaluate<number>("innerWidth")) - 32]);
					else
						assert.ok(
							pane.x - left <= 17 && right - pane.x - pane.width <= 17,
							JSON.stringify([pane, left, right]),
						);
					// A long command is one line until it is opened, and every button is there for a finger.
					const rows = await browser.evaluate<number[]>(
						`[...document.querySelectorAll("[data-tung-check]")].map((e) => e.offsetHeight)`,
					);
					assert.deepEqual(new Set(rows), new Set([phone ? 44 : 36]));
					const small = await browser.evaluate<
						string[]
					>(`[...document.querySelectorAll("[data-tung-checks-pane] button")]
					.filter((e) => e.offsetHeight < ${phone ? 36 : 32} || e.offsetWidth < ${phone ? 36 : 32}).map((e) => e.outerHTML)`);
					assert.deepEqual(small, []);
				},
			});
			await more("03-unknown");
			await file(
				"package.json",
				JSON.stringify({ name: "shop", scripts: { check: "test -f total.txt", lint: "true", test: "sh test.sh" } }),
			);
			await file("total.txt", "slow\n");
			const run = keep((k, ctx) => k.run({}, ctx));
			await browser.wait(`${standing("running")} && ${there('[data-tung-check="npm test"][data-state="running"]')}`);
			await shoot("04-running", standing("running"));
			await more("04-running");
			await keep((k, ctx) => k.stop({}, ctx));
			await run;
			await file("total.txt", "2\n");
			await keep((k, ctx) => k.run({}, ctx));
			await shoot("05-failed", standing("failed"), {
				holds: async () => {
					// What went wrong is read without a press, and no window of its own is there to scroll in.
					const { text, all, bottom, high } = await browser.evaluate<{
						text: string;
						all: boolean;
						bottom: number;
						high: number;
					}>(`(() => {
					const said = document.querySelector("[data-tung-check-output]");
					return { text: said.textContent, all: said.scrollHeight <= said.clientHeight, bottom: said.getBoundingClientRect().bottom, high: innerHeight };
				})()`);
					assert.match(text, /^✖ shows the total with tax/);
					assert.match(text, /2 !== 3/);
					assert.ok(all && bottom < high, `all of it in sight: ${bottom} of ${high}`);
					// The rest is a press away, on the page itself.
					await browser.click("[data-tung-checks-all]");
					await browser.wait(`(() => {
					const said = document.querySelector("[data-tung-check-output]");
					return said.textContent.includes("adds item 22 to the cart") && said.scrollHeight <= said.clientHeight;
				})()`);
					await browser.click("[data-tung-checks-all]");
					await browser.wait(
						`!document.querySelector("[data-tung-check-output]").textContent.includes("adds item 22")`,
					);
				},
			});
			await more("05-failed");
			await shoot("05b-fix", there("[data-tung-goal-text]"), { press: "[data-tung-goal-begin]" });
			await goal({});
			await shoot("06-going", there('[data-tung-goal="going"]'), {
				holds: async () => {
					assert.equal(
						await count("[data-tung-goal-stop], [data-tung-checks-stop], [data-tung-checks-run]"),
						1,
						"one press, Stop",
					);
					const [goal, checks] = [
						await browser.box('[data-tung-goal="going"]'),
						await browser.box("[data-tung-checks-standing]"),
					];
					assert.ok(goal.y < checks.y, "what goes on stands first");
				},
			});
			await more("06-going");
			await goal({ over: "same", round: 3 });
			await shoot("07-same", there('[data-tung-goal="same"]'));
			await more("07-same");
			await goal({
				over: "failed",
				why: messages.message(
					"words",
					"The model provider answered 529: Overloaded. https://api.example.com/v1/messages?request=req_011CQpX8sT9mWwZVfKqLb2nE",
				),
			});
			await shoot("08-goal-failed", there('[data-tung-goal="failed"]'));
			await more("08-goal-failed");
			await file("total.txt", "3\n");
			await shoot("09-stale", standing("stale"));
			await more("09-stale");
			await keep((k, ctx) => k.run({}, ctx));
			await goal({ over: "reached" });
			await shoot("10-reached", there('[data-tung-goal="reached"]'));
			await more("10-reached");
			await goal(null);
			await shoot("11-passed", standing("passed"));
			await more("11-passed");
			await shoot("11b-begin", there("[data-tung-goal-text]"), { press: "[data-tung-goal-begin]" });
			const tooMany = async () => {
				const refused = `document.querySelector("[data-tung-checks-use]").disabled && document.body.textContent.includes("12 commands at most.")`;
				await browser.type(
					"[data-tung-checks-commands]",
					"\n".concat(...Array.from({ length: 13 }, (_, n) => `make ${n}\n`)),
				);
				await browser.wait(refused);
			};
			await shoot("12-edit", there("[data-tung-checks-setup]"), {
				press: "[data-tung-checks-edit]",
				holds: tooMany,
			});
			await rename(join(folder.root, ".git"), join(folder.root, "git"));
			await browser.reload();
			await shoot("13-problem");
		} finally {
			console.log(wide.join("\n"));
			await page.close(context);
			await folder.gone();
		}
		assert.deepEqual(wide, []);
	},
);
