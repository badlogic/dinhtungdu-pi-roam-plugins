// The result as pictures, as the person meets it: with the conversation's answer, before and after side by side, large at
// a press and swiped through, a video in its place, "Show me" for the newest again, and the piece's own sheet. On a
// desktop and on a phone. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TASKS_SHOTS=<folder> and
// TASKS_BESIDE=studio as in browser.test.ts.
process.env.TASKS_LOOK_MS = "3600000";
process.env.TASKS_GATHER_MS = "500";

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	BROWSER_SKIP,
	Browser,
	DESKTOP,
	openPage,
	owner,
	PHONE,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { faults } from "./faults.ts";
import { film, sharp } from "./film.ts";
import { pause, pluginsWith, stepIn, world } from "./world.ts";

const BESIDE = (process.env.TASKS_BESIDE?.split(",") ?? []).filter((name) => name !== "");
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const FILMS = await promisify(execFile)("ffmpeg", ["-version"]).then(
	() => true,
	() => false,
);
const ANSWER = "Apple Pay is in the cart: two taps, and no card number to type.";
const VIEWER = "[data-tung-viewer]";

/** What the piece changed: a shop's cart, with a card form before and Apple Pay after, whose sheet comes up. */
const cart = (pays: boolean) =>
	`data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><meta name=viewport content="width=device-width">
<style>*{box-sizing:border-box}body{margin:0;font:16px -apple-system,system-ui;color:#1c1b1a;background:#faf8f4;height:100vh;overflow:hidden;padding:64px 20px}
h1{font-size:28px;margin:0 0 20px}.i{display:flex;gap:14px;align-items:center;padding:14px 0;border-top:1px solid #e8e3da}.p{width:56px;height:56px;border-radius:12px}
.i b{display:block;font-weight:600}.i small{color:#77716a}.i span{margin-left:auto}.t{display:flex;justify-content:space-between;font-weight:600;font-size:19px;border-top:1px solid #e8e3da;padding:18px 0 26px}
input{width:100%;height:50px;border:1px solid #d6d0c6;border-radius:12px;padding:0 14px;font:inherit;margin-bottom:10px;background:#fff}
button{width:100%;height:54px;border:0;border-radius:14px;font:600 18px system-ui;color:#fff;background:#1c1b1a}
.s{position:fixed;inset:auto 0 0;background:#fff;border-radius:24px 24px 0 0;padding:28px 20px 44px;box-shadow:0 -8px 40px #0003;transform:translateY(105%);transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.on .s{transform:none}.s p{display:flex;justify-content:space-between;margin:0 0 18px}</style>
<h1>Your cart</h1><div class=i><div class=p style="background:#d9c7a8"></div><div><b>Linen shirt</b><small>Sand, M</small></div><span>€59</span></div>
<div class=i><div class=p style="background:#8fa39a"></div><div><b>Canvas tote</b><small>Olive</small></div><span>€24</span></div>
<div class=t><span>Total</span><span>€83</span></div>
${pays ? "<button onclick=\"document.body.className='on'\">Pay with Apple Pay</button><div class=s><p><b>Greenleaf Shop</b><b>€83.00</b></p><p><span>Visa</span><span>•••• 4242</span></p><button>Confirm with Face ID</button></div>" : "<input placeholder='Card number'><input placeholder='Name on card'><input placeholder='MM / YY'><button>Pay €83</button>"}`)}`;

describe("the result as pictures", { concurrency: 2 }, () => {
	for (const [where, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const satisfies readonly (readonly [string, Viewport])[])
		it(
			`comes with the answer, and is looked at on a ${where}`,
			{ skip: BROWSER_SKIP || (!FILMS && "no ffmpeg to film with"), timeout: 110_000 },
			async (t) => {
				const page = await openPage(
					{ plugins: pluginsWith(BESIDE), as: owner, viewport, colorScheme: "light" },
					context,
				);
				const { browser, server } = page;
				const w = await world([], { server, owner: page.as });
				const studio = await Browser.start();
				let open = true;
				const close = async () => {
					if (!open) return;
					open = false;
					await studio.close();
					await page.close(context);
					await w.close();
				};
				t.signal.addEventListener("abort", () => void close());
				const shot = async (name: string) => {
					if (process.env.TASKS_SHOTS === undefined) return;
					for (const scheme of ["dark", "light"] as const) {
						await browser.colorScheme(scheme);
						await pause(500);
						await browser.screenshot(join(process.env.TASKS_SHOTS, `proof-${name}-${where}-${scheme}.png`));
					}
				};
				const file = (name: string) => join(w.top, name);
				try {
					// What a piece's session does before its finish: the view before, after, and moving.
					await sharp(studio);
					await studio.open(cart(false));
					await studio.screenshot(file("before.png"));
					await studio.open(cart(true));
					await studio.screenshot(file("after.png"));
					await film(studio, file("pay.mp4"), () => studio.evaluate("document.querySelector('button').click()"));
					await studio.screenshot(file("sheet.png"));

					const lead = await w.model("Lead", [
						stepIn(w.top),
						"I'm on it.",
						stepIn(w.top),
						ANSWER,
						stepIn(w.top),
						"Here it is again.",
						...Array.from({ length: 6 }, () => [stepIn(w.top), "Fine."]).flat(),
					]);
					const shop = await w.project("Shop", lead);
					await page.open(`/at/w/${shop.conversation}?app=${CodingApp}`);
					await browser.wait(there("[data-coding-session] [data-message]"));
					const type = async (text: string) => {
						await browser.type("[data-coding-session] [data-message]", text);
						await browser.click("[data-coding-session] [data-composer-send]");
					};
					await w.leave("Add Apple Pay", [
						"finish",
						{
							note: "Apple Pay is in the cart.",
							pictures: [
								{ path: file("after.png"), before: file("before.png"), video: file("pay.mp4") },
								{ path: file("sheet.png") },
							],
						},
					]);
					const begun = await w.leave("Shop", [
						"start",
						{ pieces: [{ title: "Add Apple Pay", brief: "Over the card form." }] },
					]);
					await type("People should be able to pay with their phone");
					await begun();
					const shows = await w.leave("Shop", ["look", { task: 1 }], ["show", { tasks: [1] }]);
					const [, shown] = await shows();
					assert.ok(shown?.ok, shown?.no);
					await browser.wait(says(ANSWER));
					await browser.wait(`document.querySelectorAll('[data-tung-picture=""] img').length === 3`);
					await w.idle(shop.conversation);
					await shot("chat");
					type Seen = { x: number; right: number; height: number; top: number; caption: string }[];
					const tiles = await browser.evaluate<Seen>(
						`[...document.querySelectorAll("[data-tung-pictures] figure")].map((one) => { const { x, right, top, height } = one.querySelector("button").getBoundingClientRect(); return { x, right, top, height, caption: one.textContent }; })`,
					);
					assert.deepEqual(
						tiles.map(({ caption }) => caption),
						["Before", "After", ""],
						"no other words, and no file names",
					);
					assert.equal(
						new Set(tiles.map(({ height, top }) => `${Math.round(height)} ${Math.round(top)}`)).size,
						1,
					);
					for (const { x, right, height } of tiles) {
						assert.ok(height <= viewport.height * 0.36 && height > 150, `${height} high`);
						assert.ok(x >= 0 && right <= viewport.width, `${x} to ${right}`);
						assert.ok(right - x >= 44);
					}

					if (viewport === PHONE) {
						await browser.size({ ...PHONE, width: 420 });
						await browser.wait(
							`innerWidth === 420 && [...document.querySelectorAll("[data-tung-pictures] figure")].every((one) => one.getBoundingClientRect().right <= 420)`,
						);
						assert.equal(await browser.evaluate("document.documentElement.scrollWidth"), 420);
						await browser.size(PHONE);
					}

					// Large at a press, and the next by a swipe or an arrow.
					const said = (word: string) =>
						`document.querySelector(${JSON.stringify(VIEWER)})?.textContent.includes(${JSON.stringify(word)})`;
					await browser.click('figure:first-of-type [data-tung-picture=""]');
					await browser.wait(said("Before"));
					await pause(500);
					await shot("large");
					if (viewport === PHONE) await browser.swipe(320, 420, 60, 420);
					else await browser.click(`${VIEWER} [data-direction="next"]`);
					await browser.wait(said("After"));
					await browser.wait(
						`document.querySelector(${JSON.stringify(`${VIEWER} [data-current] video`)})?.currentTime > 0.1`,
					);
					await browser.back();
					await browser.wait(`!${there(VIEWER)}`);

					// The video plays in its place, without a sound, and is a still again once it is over.
					await browser.click('[data-tung-video="still"]');
					await browser.wait(there('[data-tung-video="playing"] video'));
					await browser.wait(`document.querySelector('[data-tung-video="playing"] video')?.currentTime > 0.1`);
					assert.equal(await browser.evaluate(there(VIEWER)), false);
					assert.equal(await browser.evaluate(`document.querySelector("[data-tung-video] video").muted`), true);
					// Its colours are the picture's: nothing flashes as it begins.
					const [moving, still] = await browser.evaluate<[number[], number[]]>(`["video", "img"].map((name) => {
						const canvas = Object.assign(document.createElement("canvas"), { width: 20, height: 20 });
						const on = canvas.getContext("2d");
						on.drawImage(document.querySelector('[data-tung-video="playing"] ' + name), 0, 0, 20, 20);
						return [...on.getImageData(1, 1, 1, 1).data];
					})`);
					for (const [nth, value] of moving.entries())
						assert.ok(Math.abs(value - (still[nth] as number)) <= 4, `${moving} beside ${still}`);
					await shot("plays");
					await browser.wait(there('[data-tung-video="still"]'));

					// "Show me" brings the newest again.
					const again = await w.leave("Shop", ["show", {}]);
					await type("Show me");
					assert.ok((await again())[0]?.ok);
					await browser.wait(`document.querySelectorAll("[data-tung-pictures]").length === 2`);
					await browser.wait(says("Here it is again."));
					await w.idle(shop.conversation);
					await browser.wait(`document.querySelectorAll('[data-tung-picture=""]').length === 6`);
					await shot("again");

					// They stand there after a reload, and in the piece's sheet on the project's page.
					await page.open(`/at/w/${shop.workspace}?app=${CodingApp}`);
					await browser.wait(there('[data-tung-home] [data-tung-piece="1"]'));
					await browser.evaluate(`document.querySelector('[data-tung-piece="1"] [data-tung-piece-more]').click()`);
					await browser.wait(
						`document.querySelectorAll('[data-tung-piece-sheet] [data-tung-picture=""]').length === 3`,
					);
					await shot("sheet");
					await browser.click('[data-tung-piece-sheet] figure:first-of-type [data-tung-picture=""]');
					await browser.wait(said("Before"));
					await browser.escape();
					await browser.wait(`!${there(VIEWER)}`);
					assert.equal(await browser.evaluate(there("[data-tung-piece-sheet]")), true, "the sheet is still there");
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
