// The proof as a person meets it: nothing yet, points said, some proven and one failed by another session, its steps with
// their pictures and a film, out of date and back again, all of it proven, and the same after a restart of Pi. On a desktop
// and a phone. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; CHECKS_SHOTS=<folder> keeps pictures in light and
// dark, CHECKS_BESIDE=studio runs it with other plugins on.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { BACKGROUND_CONTEXT as context, type SessionId } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	Browser,
	callAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { film, sharp } from "../../tasks/test/film.ts";
import { Proof } from "../contract.server.ts";
import { agentIn, type Call } from "./agents.ts";
import { faults } from "./faults.ts";
import { at, pause, shop } from "./shop.ts";

const BESIDE = (process.env.CHECKS_BESIDE?.split(",") ?? []).filter((n) => n !== "").map((n) => at(`../../${n}/`));
const SHOTS = process.env.CHECKS_SHOTS;
const FILMS = await promisify(execFile)("ffmpeg", ["-version"]).then(
	() => true,
	() => false,
);
const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const START = "[data-coding-start-composer]";
const SESSION = "[data-coding-session]";
const PANE = "[data-tung-checks-pane]";
const MARK = "[data-tung-checks]";
const VIEWER = "[data-tung-viewer]";
const standing = (point: number, how: string) => there(`[data-tung-point="${point}"][data-standing="${how}"]`);
const press = (point: number) => `[data-tung-point="${point}"] > button`;

const POINTS = [
	"Someone can pay with Apple Pay from the cart",
	"The receipt comes by mail within a minute, with the same total the cart had and every item on it",
	"On an iPhone, Face ID confirms the payment",
	"The total counts every item in the cart",
	"An order that was cancelled isn't charged",
];

const page = (body: string) =>
	`data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><meta name=viewport content="width=device-width">
<style>*{box-sizing:border-box}body{margin:0;font:16px -apple-system,system-ui;color:#1c1b1a;background:#faf8f4;height:100vh;overflow:hidden;padding:64px 20px}
h1{font-size:28px;margin:0 0 20px}.i{display:flex;gap:14px;align-items:center;padding:14px 0;border-top:1px solid #e8e3da}.p{width:56px;height:56px;border-radius:12px}
.i b{display:block;font-weight:600}.i small{color:#77716a}.i span{margin-left:auto}.t{display:flex;justify-content:space-between;font-weight:600;font-size:19px;border-top:1px solid #e8e3da;padding:18px 0 26px}
button{width:100%;height:54px;border:0;border-radius:14px;font:600 18px system-ui;color:#fff;background:#1c1b1a}
.s{position:fixed;inset:auto 0 0;background:#fff;border-radius:24px 24px 0 0;padding:28px 20px 44px;box-shadow:0 -8px 40px #0003;transform:translateY(105%);transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.on .s{transform:none}.s p{display:flex;justify-content:space-between;margin:0 0 18px}</style>${body}`)}`;
const cart = (total: string) =>
	page(`<h1>Your cart</h1><div class=i><div class=p style="background:#d9c7a8"></div><div><b>Linen shirt</b><small>Sand, M</small></div><span>€59</span></div>
<div class=i><div class=p style="background:#8fa39a"></div><div><b>Canvas tote</b><small>Olive</small></div><span>€24</span></div>
<div class=t><span>Total</span><span>${total}</span></div>
<button onclick="document.body.className='on'">Pay with Apple Pay</button><div class=s><p><b>Greenleaf Shop</b><b>${total}</b></p><p><span>Visa</span><span>•••• 4242</span></p><button>Confirm</button></div>`);
const INBOX = page("<h1>Inbox</h1><p style='color:#77716a'>No mail</p>");
const THANKS = page("<h1>Thank you</h1><p>Order 1042 is paid. The receipt is on its way to ann@example.com.</p>");

describe("the proof", { concurrency: 2 }, () => {
	for (const [where, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const satisfies readonly (readonly [string, Viewport])[])
		it(
			`is read point by point on a ${where}`,
			{ skip: BROWSER_SKIP || (!FILMS && "no ffmpeg to film with"), timeout: 110_000 },
			async (t) => {
				const folder = await shop();
				const seen = join(folder.root, "..", "seen");
				await mkdir(seen);
				const opened = await openPage(
					{ plugins: [at("../"), ...BESIDE, TEST_MODEL_PROVIDER], as: owner, viewport, colorScheme: "light" },
					context,
				);
				const { browser } = opened;
				let { server } = opened;
				const app = await Browser.start();
				let up = true;
				const close = async () => {
					if (!up) return;
					up = false;
					await app.close();
					await browser.close();
					await server.close(context);
					await folder.gone();
				};
				t.signal.addEventListener("abort", () => void close());
				const shot = async (name: string) => {
					if (SHOTS === undefined) return;
					for (const scheme of ["dark", "light"] as const) {
						await browser.colorScheme(scheme);
						await pause(500);
						await browser.screenshot(join(SHOTS, `proof-${name}-${where}-${scheme}.png`));
					}
				};
				const proof = <T>(
					does: (
						held: { say: never; prove: (args: { session: SessionId; by: SessionId }, ctx: never) => Promise<T> },
						ctx: never,
					) => Promise<T>,
				) => server.host.root(async (ctx) => does((await ctx.get(Proof, {})) as never, ctx as never), context);
				const proven = async (of: SessionId, calls: readonly Call[]) => {
					const prover = await agentIn(
						server,
						opened.as,
						folder.root,
						seen,
						[["points", {}], ...calls],
						"Prove the cart",
					);
					await proof((held, ctx) => held.prove({ session: of, by: prover.session }, ctx));
					for (const [nth] of [["points"], ...calls].entries()) {
						const answer = await prover.next();
						if (nth > 0) assert.equal(answer.kept, true, answer.next);
					}
				};
				const file = (name: string) => join(seen, name);
				const wide = () => browser.evaluate<number>("document.documentElement.scrollWidth - innerWidth");
				try {
					// What a prover brings along from the app it used.
					await sharp(app);
					await app.open(cart("€59"));
					await app.screenshot(file("before.png"));
					await app.open(cart("€83"));
					await app.screenshot(file("cart.png"));
					await film(app, file("pay.mp4"), () => app.evaluate("document.querySelector('button').click()"));
					await app.screenshot(file("sheet.png"));
					await app.open(THANKS);
					await app.screenshot(file("thanks.png"));
					await app.open(INBOX);
					await app.screenshot(file("inbox.png"));
					await writeFile(
						file("orders.txt"),
						"order | state | total | paid with\n 1042 | paid  | 83.00 | apple_pay\n(1 row)\n",
					);
					await writeFile(file("mail.txt"), "$ mailbox --to ann@example.com --since 5m\n0 messages\n");

					const project = await server.host.root(async (ctx) => {
						const things = await ctx.get(Things, {});
						const pi = await things.pi({}, ctx);
						const say = (points: string[]) => [
							callAnswer("codemode", {
								code: `return await tools.tung__checks__points(${JSON.stringify({ points })});`,
							}),
							"Those are the points. Apple Pay is in the cart now, over the card form.",
						];
						const script = [
							"Over the card form, or instead of it?",
							...say(POINTS),
							...say([POINTS[0], POINTS[1], POINTS[3]] as string[]),
						];
						const provider = await testModelProvider(server, { workspace: pi, by: opened.as, script }, context);
						const { workspace } = await makeWorkspace(
							things,
							Project,
							{
								workspace: pi,
								name: "Shop",
								input: {
									folder: folder.root,
									model: { provider, model: ids.model("faux-1"), thinking: "off" },
								},
								by: { kind: "person", person: opened.as.person },
							},
							ctx,
						);
						return workspace;
					}, context);

					// From Coding's sidebar into a session, as a person gets there, and to the panel before there is anything.
					await browser.size(DESKTOP);
					await opened.open(`/?app=${CodingApp}`);
					const row = `[data-coding-row="${project}"]`;
					await browser.wait(there(row));
					await browser.click(`${row} [data-coding-row-name]`);
					await browser.wait(`document.querySelector("${START}")?.textContent.includes("Shop") === true`);
					await browser.type(`${START} [data-message]`, "Let people pay with their phone");
					await browser.click(`${START} [data-composer-send]`);
					await browser.wait(`document.body.textContent.includes("Over the card form, or instead")`);
					const session = (await browser.evaluate<string>("location.pathname")).split("/").at(-1) as SessionId;
					assert.ok(session, "the session's address");
					assert.equal(await browser.evaluate(there(MARK)), false, "nothing to say, no mark");
					const open = async () => {
						if (await browser.evaluate<boolean>(there(PANE))) return;
						await browser.wait(there(MARK));
						await browser.settled(MARK);
						await browser.click(MARK);
						await browser.wait(there(PANE));
						await pause(400);
					};
					const send = async (text: string) => {
						if (viewport.phone && (await browser.evaluate<boolean>(there(PANE)))) await browser.back();
						await browser.type(`${SESSION} [data-message]`, text);
						await browser.settled(`${SESSION} [data-composer-send]`);
						await browser.click(`${SESSION} [data-composer-send]`);
					};
					if (!viewport.phone) {
						await browser.click("[data-coding-add]");
						await browser.wait(there('[data-coding-add-item="tung.checks.pane"]'));
						await browser.click('[data-coding-add-item="tung.checks.pane"]');
						await browser.wait(there(`${PANE} [data-tung-checks-begin]`));
						await shot("0-nothing");
					}

					await send("Over it");
					await browser.wait(there('[data-tung-checks="unknown"]'));
					// Not before it is sent: a box drawn anew for another size loses what is typed in it.
					await browser.size(viewport);
					await open();
					await browser.wait(standing(5, "untried"));
					await shot("1-said");

					const pay = {
						point: 1,
						steps: [
							{
								did: "Open the cart from the shop's front page",
								saw: "Two items, €83, and a button for Apple Pay",
								held: true,
								picture: file("cart.png"),
							},
							{
								did: "Press Pay with Apple Pay",
								saw: "The sheet comes up with the shop's name and €83",
								held: true,
								picture: file("sheet.png"),
								film: file("pay.mp4"),
							},
							{
								did: "Confirm with the test card",
								saw: "Order 1042 is paid, once",
								held: true,
								picture: file("thanks.png"),
								read: file("orders.txt"),
							},
						],
					};
					const mail = (held: boolean) => ({
						point: 2,
						steps: [
							{
								did: "Pay for the cart as ann@example.com",
								saw: "Order 1042 is paid",
								held: true,
								picture: file("thanks.png"),
							},
							{
								did: "Wait a minute and open the inbox",
								saw: held ? "The receipt, €83" : "No mail came, and the shop's mail server got none",
								held,
								picture: file(held ? "thanks.png" : "inbox.png"),
								read: file("mail.txt"),
							},
						],
					});
					const total = {
						point: 4,
						before: "HEAD",
						steps: [
							{
								did: "Put a shirt and a tote in the cart",
								saw: "€83, both of them",
								held: true,
								picture: file("cart.png"),
								before: { saw: "€59, the shirt alone", held: false, picture: file("before.png") },
							},
						],
					};
					await folder.write("4\n");
					await proven(session, [
						["prove", pay],
						["prove", mail(false)],
						["prove", { point: 3, unchecked: "It needs a real iPhone with a card in its wallet" }],
						["prove", total],
					]);
					await browser.wait(standing(2, "failed"));
					await browser.wait(standing(4, "proven"));
					// The first that failed is open; what went wrong is read without a press.
					await browser.wait(there('[data-tung-point="2"] [data-tung-step="failed"]'));
					assert.equal(await browser.text("[data-tung-proof]"), "2 of 5 proven");
					assert.equal(await wide(), 0);
					await browser.wait(
						`document.querySelectorAll('[data-tung-tried="2"] [data-tung-picture=""]').length === 2`,
					);
					await shot("2-failed");
					if (viewport.phone) {
						await browser.back();
						await browser.wait(there('[data-tung-checks="failed"]'));
						await shot("2-mark");
						await open();
					}
					await browser.click(press(2));
					await browser.click(press(1));
					await browser.wait(
						`document.querySelectorAll('[data-tung-tried="1"] [data-tung-picture=""]').length === 3`,
					);
					await shot("3-steps");
					// A film plays where it stands, and is large at a second press; the pictures are swiped through.
					const moving = '[data-tung-tried="1"] [data-tung-video]';
					await browser.evaluate(`document.querySelector('${moving}').scrollIntoView({ block: "center" })`);
					await browser.settled(moving);
					await browser.click(moving);
					await browser.wait(there('[data-tung-video="playing"] video'));
					await browser.click(moving);
					await browser.wait(there(`${VIEWER} video`));
					await shot("3-large");
					await browser.back();
					await browser.wait(`!(${there(VIEWER)})`);
					await browser.evaluate(
						`document.querySelector('[data-tung-tried="1"] [data-tung-step]:last-child').scrollIntoView({ block: "end" })`,
					);
					await shot("3-underneath");
					await browser.click(press(1));
					await browser.click(press(4));
					await browser.wait(
						`document.querySelectorAll('[data-tung-tried="4"] [data-tung-picture=""]').length === 2`,
					);
					await browser.evaluate(
						`document.querySelector('[data-tung-tried="4"]').scrollIntoView({ block: "center" })`,
					);
					await shot("4-before");

					// The files change: out of date, and back again with them.
					await folder.write("5\n");
					await browser.wait(standing(1, "stale"));
					await browser.wait(standing(3, "unchecked"));
					await shot("5-stale");
					await folder.write("4\n");
					await browser.wait(standing(1, "proven"));

					// The project's commands, one line under the points until one fails.
					await browser.evaluate(
						`document.querySelector("[data-tung-checks-begin]").scrollIntoView({ block: "center" })`,
					);
					await browser.click("[data-tung-checks-begin]");
					await browser.wait(
						`document.querySelector("[data-tung-checks-commands]")?.value === "npm run check\\nnpm test"`,
					);
					await shot("6-commands");
					// Only the view itself scrolls: nothing around it was moved, so all of the form is there.
					const moved = await browser.evaluate<number>(`(() => {
						let moved = 0;
						for (let at = document.querySelector("${PANE}"); at !== null; at = at.parentElement) if (at.scrollTop > 0) moved++;
						return moved;
					})()`);
					assert.equal(moved, 1);
					await browser.click("[data-tung-checks-use]");
					await browser.wait(there("[data-tung-checks-fold]"));
					assert.equal(await browser.evaluate(there("[data-tung-check]")), false);
					await browser.click("[data-tung-checks-run]");
					await browser.wait(there('[data-tung-check="npm test"][data-state="failed"]'));

					// Mended, and proven anew by another session: the points left are those of the work.
					await folder.write("3\n");
					await browser.wait(there('[data-tung-checks-standing="stale"]'));
					await browser.settled("[data-tung-checks-run]");
					await browser.click("[data-tung-checks-run]");
					await browser.wait(there('[data-tung-checks-standing="passed"]'));
					await proven(session, [
						["prove", pay],
						["prove", mail(true)],
						["prove", { ...total, before: "HEAD" }],
					]);
					await browser.wait(standing(2, "proven"));
					await send("Face ID and cancelled orders are for another day");
					await browser.wait(there('[data-tung-checks="passed"]'));
					await open();
					await browser.wait(`document.querySelectorAll("[data-tung-point]").length === 3`);
					assert.equal(await browser.text("[data-tung-proof]"), "All 3 proven");
					await shot("7-all");
					assert.deepEqual(browser.errors, []);
					assert.deepEqual(faults(server.errors), []);

					// Another session has its own, and all of it is there after a restart.
					const other = await agentIn(
						server,
						opened.as,
						folder.root,
						seen,
						[["points", { points: ["The shop opens in German"] }]],
						"German",
					);
					await other.next();
					const kept = await browser.evaluate<string>("JSON.stringify(localStorage)");
					server = await server.restart(context);
					const origin = `http://127.0.0.1:${server.port}`;
					await browser.open(`${origin}/_pi-roam/signed-in`);
					await browser.evaluate(`Object.assign(localStorage, ${kept})`);
					await browser.open(`${origin}/at/w/${session}?app=${CodingApp}`);
					await browser.wait(there('[data-tung-checks="passed"]'));
					await open();
					await browser.click(press(1));
					await browser.wait(
						`document.querySelectorAll('[data-tung-tried="1"] [data-tung-picture=""]').length === 3`,
					);
					await browser.open(`${origin}/at/w/${other.session}?app=${CodingApp}`);
					await browser.wait(there('[data-tung-checks="unknown"]'));
					await open();
					await browser.wait(
						`document.querySelector("${PANE}")?.textContent.includes("The shop opens in German")`,
					);
					assert.equal(await browser.text("[data-tung-proof]"), "0 of 1 proven");
				} finally {
					await close();
				}
			},
		);
});
