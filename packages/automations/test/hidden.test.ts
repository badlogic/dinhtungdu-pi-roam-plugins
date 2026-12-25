// A quiet run in its chat with Studio on, looked at frame by frame while it goes on: with nothing new it is never there,
// nothing moves and the session stays read; with news its answer alone is; a failure is seen, also once its automation is
// gone. What isn't shown is found from the automation, and a chat with nothing but such runs for days still leads to what
// was said before. Without Studio it is a line as any run, over the steps Pi draws. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; AUTOMATIONS_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";
import { BACKGROUND_CONTEXT as context, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, callAnswer, DESKTOP, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { DetailLevel } from "../../studio/detail.ts";
import { type AutomationId, AutomationKind } from "../contract.ts";
import { automationsPlugin } from "../plugin.ts";
import { Store } from "../store.ts";
import { faults } from "./faults.ts";
import { openShop, STILL, STUDIO, there } from "./shop.ts";

process.env.AUTOMATIONS_LOOK_MS = "100";

const NOTHING = callAnswer("codemode", {
	code: "return await tools.tung__automations__automation__nothing_new({});",
});
const WORK = callAnswer("bash", { command: "sleep 1" });
const TALK = Array.from({ length: 24 }, (_, at) => `${at + 1}. The cart was looked at from every side.`).join("\n\n");
const NEWS = "Two new errors, both in the cart.";
const NAME = "Look after the threads";
/** What of the conversation is seen: each row with a height and in sight, by its first words. */
const SEEN = `[...document.querySelectorAll("[data-transcript] [data-row-key]")].filter((row) => row.getBoundingClientRect().height > 0 && row.checkVisibility({ opacityProperty: true })).map((row) => row.dataset.rowKey === "edge" ? "edge" : row.innerText.slice(0, 40))`;
/** Writes down, at every frame, what is seen and where the last answer stands, wherever that differs by more than
 * the pixel Pi's list rounds away on an iPhone as any run begins. */
const FILM = `(() => {
	window.film = [];
	let before;
	const look = () => {
		const list = document.querySelector("[data-transcript-scroller]");
		const [last] = [...list.querySelectorAll("[data-transcript-answer]")].filter((one) => one.getClientRects().length > 0).slice(-1);
		const now = { seen: ${SEEN}, high: list.scrollHeight, last: last?.getBoundingClientRect().top };
		const same = before !== undefined && before.high === now.high && Math.abs(before.last - now.last) < 1.5 && before.seen.join() === now.seen.join();
		if (!same) {
			window.film.push(JSON.stringify(now));
			before = now;
		}
		window.filming = requestAnimationFrame(look);
	};
	look();
})()`;
const CUT = `(() => { cancelAnimationFrame(window.filming); return window.film; })()`;

async function open(t: TestContext, viewport: Viewport, studio: boolean, script: readonly string[]) {
	const colorScheme = viewport.phone ? "light" : "dark";
	const shop = await openShop({ viewport, colorScheme, beside: studio ? [STUDIO] : [], script });
	const { page, session, other } = shop;
	if (session === undefined || other === undefined) return assert.fail("no shop");
	let closing: Promise<void> | undefined;
	const close = () => {
		closing ??= page.close(context);
		return closing;
	};
	// A test that ran out of time still waits in its page: closed, it ends, and the process with it.
	t.signal.addEventListener("abort", () => void close());
	const { browser, server } = page;
	// As on an iPhone, whose browser keeps no row in place by itself: Pi's list does it another way there.
	if (viewport.phone && studio)
		await browser.call("Page.addScriptToEvaluateOnNewDocument", {
			source: `const real = CSS.supports.bind(CSS);
				CSS.supports = (...asked) => asked[0] !== "overflow-anchor" && real(...asked);
				document.addEventListener("DOMContentLoaded", () => {
					const style = document.createElement("style");
					style.textContent = "* { overflow-anchor: none !important }";
					document.head.append(style);
				});`,
		});
	const by = { kind: "person", person: page.as.person } as const;
	const thing = await server.host.root(async (ctx) => {
		const input = {
			prompt: "Check in.",
			when: { kind: "daily", time: "09:00" },
			zone: "UTC",
			limit: 288,
			quiet: true,
		} as const;
		const made = { workspace: session, name: NAME, input, by };
		return (await makeThing(await ctx.get(Things, {}), AutomationKind, made, ctx)).thing as AutomationId;
	}, context);
	/** It runs, and is over; how it went. */
	const run = () =>
		server.host.root(async (ctx) => {
			const store = await ctx.get(Store, {});
			const at = Date.now();
			await store.take({ thing, id: `${thing}:${at}`, at, byHand: true }, ctx);
			for (;;) {
				const now = (await store.rows.one.page({ thing }, 1, ctx)).items[0]?.now;
				if (now !== undefined && now.running === null && now.last !== null && now.last.at >= at)
					return now.last.how;
				await new Promise((resolve) => setTimeout(resolve, 30));
			}
		}, context);
	/** Someone writes to its session, and is answered. */
	const say = (text: string) =>
		server.host.root(async (ctx) => {
			const control = await ctx.get(SessionControl, { session: sessionOf(session) });
			const count = async () => (await control.answer({ entries: 100 }, ctx)).answers.length;
			const before = await count();
			const author = { kind: "plugin", plugin: automationsPlugin.name, name: "Ann" } as const;
			await control.send({ text, author, requestId: text }, ctx);
			while ((await count()) === before) await new Promise((resolve) => setTimeout(resolve, 30));
		}, context);
	const go = (at: WorkspaceId) => page.open(`/at/w/${at}?app=${CodingApp}`);
	const seen = () => browser.evaluate<string[]>(SEEN);
	return { ...shop, session, other, thing, run, say, go, seen, close };
}

const walk = (viewport: Viewport) => {
	const name = `${viewport.phone ? "phone" : "desktop"}-studio`;
	it(`is seen only by what it brings, on a ${name}`, { skip: BROWSER_SKIP, timeout: 90_000 }, async (t) => {
		const script = [TALK, WORK, NOTHING, WORK, NOTHING, NOTHING, WORK, NEWS, ""];
		const { page, shot, app, session, other, thing, run, say, go, seen, close } = await open(
			t,
			viewport,
			true,
			script,
		);
		const { browser, server } = page;
		const look = async (what: string) => {
			await browser.wait(STILL);
			await shot(`hidden-${what}-${name}`);
		};
		try {
			await say("How is the cart?");
			await go(session);
			await browser.wait(`document.querySelector("[data-transcript-answer-foot]") !== null`);
			await browser.wait(STILL);
			const before = await seen();
			// The phone with Studio stands for an iPhone.
			assert.equal(await browser.evaluate(there("[data-transcript-scroller][data-reversed]")), viewport.phone);
			await look("before");

			// Read at its end, then further up: not one frame shows or moves anything.
			for (const top of [undefined, 40]) {
				if (top !== undefined)
					await browser.evaluate(`document.querySelector("[data-transcript-scroller]").scrollTop = ${top}`);
				await new Promise((resolve) => setTimeout(resolve, 300));
				await browser.evaluate(FILM);
				assert.equal(await run(), "done");
				await new Promise((resolve) => setTimeout(resolve, 500));
				const film = await browser.evaluate<string[]>(CUT);
				assert.equal(film.length, 1, `something moved: ${film.join("\n")}`);
			}
			assert.deepEqual(await seen(), before);
			await look("nothing");

			// Nor does the session ask for the person elsewhere.
			await go(other);
			await browser.wait(there("[data-coding-session]"));
			await run();
			await new Promise((resolve) => setTimeout(resolve, 700));
			assert.equal(await browser.evaluate(`document.body.textContent.includes("Needs you")`), false, "still read");
			await go(session);
			await browser.wait(`document.querySelector("[data-transcript-answer-foot]") !== null`);
			assert.deepEqual(await seen(), before, "opened anew it isn't there either");

			// News: its answer comes, once, and nothing else of its turn.
			await browser.wait(STILL);
			await browser.evaluate(FILM);
			assert.equal(await run(), "done");
			await browser.wait(`document.body.textContent.includes(${JSON.stringify(NEWS)})`);
			await browser.wait(`document.querySelectorAll("[data-transcript-answer-foot]").length === 2`);
			const film = await browser.evaluate<string[]>(CUT);
			const rows = film.map((one) => (JSON.parse(one) as { seen: string[] }).seen.length);
			assert.deepEqual([...new Set(rows)], [before.length, before.length + 1], "only its answer came");
			const news = await seen();
			assert.ok(news.at(-1)?.startsWith(NEWS), news.join("\n"));
			await look("news");

			// A failure is seen.
			assert.equal(await run(), "failed");
			await browser.wait(`${SEEN}.at(-1).includes("${NAME}")`);
			assert.match((await seen()).at(-1) ?? "", / · failed$/);
			await look("failed");

			// What wasn't shown is found from the automation, and shown for that visit.
			await page.open(app);
			await browser.wait(there("[data-automation-more]"));
			await browser.click("[data-automation-more]");
			await browser.wait(there("[data-automation-nothings-unfold]"));
			await browser.wait(STILL);
			await browser.click("[data-automation-nothings-unfold]");
			await browser.wait(`document.querySelectorAll("a[data-automation-nothing]").length === 3`);
			await look("found");
			await browser.click("a[data-automation-nothing]");
			await browser.wait(`${SEEN}.filter((row) => row.includes("${NAME}")).length === 2`);
			await look("visited");
			const visited = await seen();
			assert.equal(visited.filter((row) => row.includes(NAME)).length, 2, "the visited one and the failed one");
			await go(session);
			await browser.wait(`document.querySelectorAll("[data-transcript-answer-foot]").length === 2`);
			// The failed one, as soon as the page knows that it failed.
			await browser.wait(`${SEEN}.filter((row) => row.includes("${NAME}")).length === 1`);

			// Pi's Detail level brings none of it back, and the failed one stands by what the chat has of it alone.
			const calm = await seen();
			await (await server.client(page.as, context)).root(async (ctx) => {
				await (await ctx.get(MyPreferences, { key: DetailLevel.name })).set({ version: 1, value: 3 }, ctx);
			}, context);
			await browser.wait(`!document.documentElement.hasAttribute("data-studio-quiet")`);
			assert.equal((await seen()).filter((row) => row.includes(NAME)).length, 1);
			await server.host.root(async (ctx) => {
				await (await ctx.get(Things, {})).remove({ thing }, ctx);
			}, context);
			await go(session);
			await browser.wait(`document.querySelectorAll("[data-transcript-answer-foot]").length === 2`);
			await new Promise((resolve) => setTimeout(resolve, 500));
			assert.deepEqual(
				(await seen()).filter((row) => row.includes(NAME)).map((row) => row.replace(/\s+· .*/s, "")),
				[NAME],
				"one is left of the five",
			);
			assert.equal((await seen()).length, calm.length);
			await look("gone");
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(faults(server.errors), []);
		} finally {
			await close();
		}
	});
};

/** By itself, with no Studio beside it. */
const plain = (viewport: Viewport) => {
	const name = viewport.phone ? "phone" : "desktop";
	it(`is a line over its steps without Studio, on a ${name}`, { skip: BROWSER_SKIP, timeout: 60_000 }, async (t) => {
		const script = ["The cart is in order.", WORK, NOTHING, WORK, NEWS];
		const { page, shot, session, other, run, say, go, seen, close } = await open(t, viewport, false, script);
		const { browser, server } = page;
		try {
			await say("How is the cart?");
			assert.equal(await run(), "done");
			await go(other);
			await browser.wait(there("[data-coding-session]"));
			assert.equal(await browser.evaluate(there('[data-session-mark="unread"]')), false, "still read");
			await go(session);
			await browser.wait(`${SEEN}.some((row) => row.includes("${NAME}"))`);
			await browser.wait(STILL);
			const nothing = (await seen()).slice(-2);
			assert.match(nothing[0] ?? "", /^Look after the threads\s+· \d\d:\d\d$/);
			assert.match(nothing[1] ?? "", /Ran a command/, "Pi's own line of its steps");
			assert.equal(await browser.evaluate(`document.body.innerText.includes("Show earlier messages")`), false);
			await shot(`plain-nothing-${name}`);
			assert.equal(await run(), "done");
			await browser.wait(`${SEEN}.at(-1).startsWith("${NEWS}")`);
			assert.match((await seen()).at(-3) ?? "", /^Look after the threads\s+· \d\d:\d\d$/);
			await browser.wait(STILL);
			await shot(`plain-news-${name}`);
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(faults(server.errors), []);
		} finally {
			await close();
		}
	});
};

const days = () =>
	it(
		"leads to what was said before when days of them fill the list",
		{ skip: BROWSER_SKIP, timeout: 110_000 },
		async (t) => {
			const count = 60;
			const script = [TALK, ...Array.from({ length: count }, () => NOTHING)];
			const { page, shot, session, run, say, go, close } = await open(t, PHONE, true, script);
			const { browser } = page;
			try {
				await say("How is the cart?");
				for (let at = 0; at < count; at++) {
					await run();
					// Thirty of them, more than a day has: the list still finds what was said by itself.
					if (at !== 29) continue;
					await go(session);
					await browser.wait(`${SEEN}.some((row) => row.includes("The cart was looked at"))`);
					assert.equal(await browser.evaluate(there("[data-studio-earlier]")), false);
				}
				await go(session);
				await browser.wait(there("[data-studio-earlier] [data-automation-earlier]"));
				await shot("hidden-days");
				await browser.click("[data-studio-earlier] [data-automation-earlier]");
				await browser.wait(`${SEEN}.some((row) => row.includes("The cart was looked at"))`);
				await browser.wait(STILL);
				await shot("hidden-days-before");
				assert.deepEqual(browser.errors, []);
			} finally {
				await close();
			}
		},
	);

describe("a quiet run", { concurrency: 2 }, () => {
	for (const viewport of [PHONE, DESKTOP]) {
		walk(viewport);
		plain(viewport);
	}
	days();
});
