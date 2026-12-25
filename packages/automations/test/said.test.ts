// A run as its session shows it: one quiet line with the automation's name and the time, also for runs of before and
// late ones, unfolded and folded by a press; and a quiet run that leaves its session read. On a phone and a desktop, with
// and without Studio, light and dark. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; AUTOMATIONS_SHOTS=<folder>
// keeps screenshots.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, callAnswer, DESKTOP, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { AutomationKind, SaidEntry } from "../contract.ts";
import { automationsPlugin } from "../plugin.ts";
import { Store } from "../store.ts";
import { MINUTE } from "../when.ts";
import { LONG_PROMPT, openShop, STILL, STUDIO, there } from "./shop.ts";

process.env.AUTOMATIONS_LOOK_MS = "300";

const NOTHING = callAnswer("codemode", {
	code: "return await tools.tung__automations__automation__nothing_new({});",
});
const FINE = "All fine.";
const NEWS = "Two new errors, both in the cart.";
const SCRIPT = [FINE, "The shop is up.", NOTHING, NEWS, callAnswer("bash", { command: "sleep 6" }), FINE, FINE];
const NAME = "Look after the threads";
const LINE = "[data-automation-unfold]";

const walk = (viewport: Viewport, studio: boolean) => {
	const name = `${viewport.phone ? "phone" : "desktop"}${studio ? "-studio" : ""}`;
	it(`is one quiet line on a ${name}`, { skip: BROWSER_SKIP, timeout: 90_000 }, async (t) => {
		const colorScheme = viewport.phone ? "light" : "dark";
		const beside = studio ? [STUDIO] : [];
		const { page, shot, project, session, other } = await openShop({ viewport, colorScheme, beside, script: SCRIPT });
		if (project === undefined || session === undefined || other === undefined) return assert.fail("no shop");
		const { browser, server } = page;
		let closing: Promise<void> | undefined;
		const close = () => {
			closing ??= page.close(context);
			return closing;
		};
		// A test that ran out of time still waits in its page: closed, it ends, and the process with it.
		t.signal.addEventListener("abort", () => void close());
		/** In both lights. */
		const look = async (what: string) => {
			await browser.wait(STILL);
			for (const value of ["light", "dark"]) {
				await browser.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });
				await shot(`said-${what}-${name}-${value}`);
			}
		};
		const lines = () =>
			browser.evaluate<string[]>(
				`[...document.querySelectorAll(${JSON.stringify(LINE)})].map((one) => one.textContent)`,
			);
		const open = (at: WorkspaceId) => page.open(`/at/w/${at}?app=${CodingApp}`);
		const by = { kind: "person", person: page.as.person } as const;
		/** One in `workspace` that is due, for `minutes` already; once it ran. */
		const run = (
			workspace: WorkspaceId,
			{ minutes = 0, quiet = false, ends = true }: { minutes?: number; quiet?: boolean; ends?: boolean },
		) =>
			server.host.root(async (ctx) => {
				const store = await ctx.get(Store, {});
				const when = { kind: "every", minutes: 600 } as const;
				const input = { prompt: LONG_PROMPT, when, zone: "UTC", quiet };
				const made = { workspace, name: NAME, input, by };
				const { thing } = await makeThing(await ctx.get(Things, {}), AutomationKind, made, ctx);
				const read = async () => (await store.rows.one.page({ thing }, 1, ctx)).items[0];
				const row = await read();
				assert.ok(row !== undefined);
				await store.put({ ...row, now: { ...row.now, due: Date.now() - minutes * MINUTE } }, ctx);
				for (;;) {
					const now = (await read())?.now;
					if (now?.last) {
						assert.equal(now.last.how, "done", now.last.why);
						return now.last.session as WorkspaceId;
					}
					if (!ends && now?.running?.sent) return workspace;
					await new Promise((resolve) => setTimeout(resolve, 50));
				}
			}, context);
		try {
			// A run of before: its name is only its message's author.
			await server.host.root(async (ctx) => {
				const control = await ctx.get(SessionControl, { session: sessionOf(session) });
				const author = { kind: "plugin", plugin: automationsPlugin.name, name: NAME } as const;
				const entry = { kind: SaidEntry.kind, data: { prompt: LONG_PROMPT, due: Date.now(), late: false } };
				await control.send({ text: LONG_PROMPT, author, entry, requestId: "before" }, ctx);
				while ((await control.answer({ entries: 9 }, ctx)).answers.length === 0)
					await new Promise((resolve) => setTimeout(resolve, 50));
			}, context);
			await run(session, { minutes: 300 });

			await open(session);
			await browser.wait(`document.querySelectorAll(${JSON.stringify(LINE)}).length === 2`);
			const [before, late] = await lines();
			assert.match(before ?? "", /^Look after the threads · \d\d:\d\d$/);
			assert.match(late ?? "", /^Look after the threads · \d\d:\d\d · late$/);
			assert.equal(await browser.evaluate(`document.body.textContent.includes("Read what customers wrote")`), false);
			await look("folded");
			// No bubble, no second name or time, and its edge where the answers' is.
			const seen = await browser.evaluate<{
				ground: string;
				high: number;
				left: number;
				answer: number;
				shown: number;
			}>(
				`(() => {
					const line = document.querySelector(${JSON.stringify(LINE)});
					const bubble = line.closest("[data-transcript-drawn]").parentElement;
					const said = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
					let text = said.nextNode();
					while (!text.data.includes(${JSON.stringify(FINE)})) text = said.nextNode();
					const range = document.createRange();
					range.selectNodeContents(text);
					return {
						ground: getComputedStyle(bubble).backgroundColor,
						high: bubble.getBoundingClientRect().height,
						left: line.getBoundingClientRect().left,
						answer: range.getBoundingClientRect().left,
						shown: [...bubble.children].filter((one) => one.getClientRects().length > 0).length,
					};
				})()`,
			);
			assert.equal(seen.ground, "rgba(0, 0, 0, 0)");
			assert.ok(seen.high <= 28, `${seen.high} high`);
			assert.ok(Math.abs(seen.left - seen.answer) <= 1, `its edge at ${seen.left}, the answer's at ${seen.answer}`);
			assert.equal(seen.shown, 1);

			// A press shows all it was told, a second one puts it away.
			await browser.click(`[data-automation-said="late"] ${LINE}`);
			await browser.wait(there(`[data-automation-said="late"] ${LINE}[aria-expanded="true"]`));
			const told = await browser.evaluate<string>(
				`document.querySelector('[data-automation-said="late"]').textContent`,
			);
			assert.ok(told.includes(LONG_PROMPT) && told.includes("Late: it was due"), told);
			assert.ok(
				await browser.evaluate(`document.documentElement.scrollWidth <= innerWidth`),
				"nothing scrolls sideways",
			);
			await browser.evaluate(`document.querySelector('[data-automation-said="late"]').scrollIntoView()`);
			await look("unfolded");
			await browser.click(`[data-automation-said="late"] ${LINE}`);
			await browser.wait(`!${there(`${LINE}[aria-expanded="true"]`)}`);

			// Read, and left for another session: a quiet run with nothing new changes nothing about it, one with news does.
			await browser.wait(STILL);
			await open(other);
			// Pi's own mark in the sidebar, or Studio's word in its bar.
			const unread = studio
				? `document.body.textContent.includes("Needs you")`
				: there('[data-session-mark="unread"]');
			await browser.wait(there("[data-coding-session]"));
			await run(session, { quiet: true });
			await new Promise((resolve) => setTimeout(resolve, 700));
			assert.equal(await browser.evaluate(unread), false, "still read");
			if (!viewport.phone) await look("read");
			await run(session, { quiet: true });
			if (!viewport.phone) {
				await browser.wait(unread);
				await look("unread");
			}
			await open(session);
			await browser.wait(there("[data-automation-nothing]"));
			await browser.wait(`document.body.textContent.includes(${JSON.stringify(NEWS)})`);
			await look("nothing");

			// While another run is at work it waits, and says so.
			await run(session, { ends: false });
			await run(session, { ends: false });
			await browser.wait(`document.body.textContent.includes("${NAME} · waiting")`);
			await look("waiting");

			// A new session made for a run begins with the same line.
			const fresh = await run(project, {});
			await open(fresh);
			await browser.wait(there(LINE));
			assert.match((await lines())[0] ?? "", /^Look after the threads · \d\d:\d\d$/);
			await look("fresh");
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(server.errors, []);
		} finally {
			await close();
		}
	});
};

describe("a run in its session", { concurrency: 2 }, () => {
	for (const viewport of [PHONE, DESKTOP]) for (const studio of [false, true]) walk(viewport, studio);
});
