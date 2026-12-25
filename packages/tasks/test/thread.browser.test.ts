// A finished piece's session opens with one press, though it is in the Archive by then: from the rows under Done on the
// project's page, its card in the chat, its sheet, the back button and its address. On a desktop and on a phone, without
// Studio and with it. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TASKS_SHOTS=<folder> as in
// browser.test.ts.
process.env.TASKS_LOOK_MS = "3600000";
process.env.TASKS_GATHER_MS = "500";

import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context, Workspace, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { QUIET } from "../rules.ts";
import { faults } from "./faults.ts";
import { pause, pluginsWith, stepIn, world } from "./world.ts";

const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const TITLES = ["Add Apple Pay", "Show the total", "Send parcels", "Gift cards", "Dark mode", "Say when it arrives"];
const HOME = "[data-tung-home]";
const done = (id: number) => `[data-tung-group="done"] [data-tung-piece="${id}"]`;
/** Looks at every frame whether the page says "Not available", from here on. */
const WATCHES = `(() => {
	if (window.sawNothing !== undefined) return;
	window.sawNothing = 0;
	const look = () => {
		for (const one of document.querySelectorAll("[data-things-not-available]"))
			if (one.checkVisibility({ visibilityProperty: true })) window.sawNothing++;
		requestAnimationFrame(look);
	};
	look();
})()`;

describe("a finished thread", { concurrency: 2 }, () => {
	for (const beside of ["", "studio"])
		for (const [where, viewport] of [
			["desktop", DESKTOP],
			["phone", PHONE],
		] as const satisfies readonly (readonly [string, Viewport])[])
			it(
				`opens with one press on a ${where}${beside === "" ? "" : `, with ${beside}`}`,
				{ skip: BROWSER_SKIP, timeout: 100_000 },
				async (t) => {
					const page = await openPage(
						{
							plugins: pluginsWith(beside === "" ? [] : [beside]),
							as: owner,
							viewport,
							colorScheme: viewport === PHONE ? "light" : "dark",
						},
						context,
					);
					const { browser, server } = page;
					const w = await world([], { server, owner: page.as });
					let closed: Promise<void> | undefined;
					const close = () => {
						closed ??= page.close(context).then(() => w.close());
						return closed;
					};
					t.signal.addEventListener("abort", () => void close());
					const shot = async (name: string) => {
						if (process.env.TASKS_SHOTS === undefined) return;
						await pause(900);
						const file = `thread-${name}-${where}${beside === "" ? "" : `-${beside}`}.png`;
						await browser.screenshot(join(process.env.TASKS_SHOTS, file));
					};
					try {
						const pieces = await w.model(
							"Pieces",
							Array.from({ length: 30 }, () => [stepIn(w.top), "The cart takes it now."]).flat(),
						);
						const shop = await w.project("Shop");
						const model = { provider: pieces.provider, model: pieces.model };
						for (const title of TITLES) await w.leave(title, ["finish", { note: `${title}: it is there.` }]);
						await shop.lead([
							"start",
							{ pieces: TITLES.map((title) => ({ title, brief: "In the cart.", model })) },
						]);
						for (const [at] of TITLES.entries()) await shop.piece(at + 1, "done");
						const sessions = (await shop.tasks()).map(({ session }) => session as WorkspaceId);
						const [first, second] = sessions as [WorkspaceId, WorkspaceId];
						for (const session of sessions) await w.idle(session);

						const isAway = (session: WorkspaceId) =>
							w.asServer(async (ctx) => {
								const [one] = await (await ctx.get(Things, {})).archivedOf({ workspaces: [session] }, ctx);
								return one?.archived;
							});
						const tidy = (after: number) =>
							shop.crew((held, ctx) => held.tidy({ workspace: shop.workspace, now: Date.now() + after }, ctx));
						const move = <T>(does: (move: Move, ctx: never) => Promise<T>) =>
							w.asOwner(async (ctx) =>
								does(moveOf(await ctx.get(Workspace, { workspace: shop.workspace })), ctx as never),
							);
						const putAway = (session: WorkspaceId) =>
							move((can, ctx) => can.archiveWorkspace({ workspace: session, archived: true }, ctx));
						const shows = async (session: WorkspaceId) => {
							await browser.wait(`${there(`[data-coding-session="${session}"]`)} && ${there("[data-message]")}`);
							await browser.wait(`document.body.textContent.includes("The cart takes it now.")`);
							assert.equal(await browser.evaluate("window.sawNothing"), 0, "it never said Not available");
							assert.equal(await isAway(session), false);
						};
						const home = async () => {
							await page.open(`/at/w/${shop.workspace}?app=${CodingApp}`);
							await browser.wait(there(`${HOME} [data-tung-more]`));
							await browser.evaluate(WATCHES);
						};

						// Ten minutes later, all by itself.
						await w.eventually("all put away", async () => {
							await tidy(0);
							await tidy(QUIET + 1_000);
							return (await Promise.all(sessions.map(isAway))).every((away) => away === true);
						});

						await home();
						const [heading, more] = await browser.evaluate<[number, number]>(`(() => {
							const left = (at) => { const words = document.createRange(); words.selectNodeContents(document.querySelector(at)); return words.getBoundingClientRect().left; };
							return [left('[data-tung-group="done"] h2'), left("[data-tung-more]")];
						})()`);
						assert.ok(Math.abs(heading - more) < 1, `Show more at ${more}, its heading at ${heading}`);
						await browser.click("[data-tung-more]");
						await browser.wait(there(done(1)));
						await shot("rows");
						await browser.click(`${done(1)} a`);
						await shows(first);
						await shot("open");
						// Only the one that was pressed.
						assert.equal(await isAway(second), true);

						// Put away while it is looked at, it stays away, and the page goes up as Pi has it.
						await putAway(first);
						await browser.wait(there(HOME));
						await pause(500);
						assert.equal(await isAway(first), true);

						// Its sheet.
						await browser.evaluate("window.sawNothing = 0");
						if (await browser.evaluate(there("[data-tung-more]"))) await browser.click("[data-tung-more]");
						await browser.wait(there(done(2)));
						await browser.evaluate(
							`document.querySelector(${JSON.stringify(`${done(2)} [data-tung-piece-more]`)}).click()`,
						);
						await browser.wait(there("[data-tung-piece-session]"));
						await browser.evaluate(
							`(document.querySelector("[data-tung-piece-session] button, button[data-tung-piece-session]") ?? document.querySelector("[data-tung-piece-session]")).click()`,
						);
						await shows(second);

						// Its card in the chat, then back to it once it was put away meanwhile.
						await browser.evaluate(
							`(() => { const a = document.createElement("a"); a.href = "/at/w/${shop.conversation}?app=${CodingApp}"; a.id = "to-chat"; a.textContent = "chat"; document.body.append(a); a.click(); a.remove(); })()`,
						);
						await browser.wait(there(`[data-coding-session="${shop.conversation}"] [data-tung-piece="1"] a`));
						await browser.evaluate(
							`document.querySelector('[data-coding-session="${shop.conversation}"] [data-tung-piece="1"] a').click()`,
						);
						await shows(first);
						await browser.evaluate("history.back()");
						await browser.wait(there(`[data-coding-session="${shop.conversation}"]`));
						await putAway(first);
						await pause(300);
						await browser.evaluate("history.forward()");
						await shows(first);

						// Its address, straight.
						await browser.evaluate("history.back()");
						await browser.wait(there(`[data-coding-session="${shop.conversation}"]`));
						await putAway(first);
						await page.open(`/at/w/${first}`);
						await browser.evaluate(WATCHES);
						await shows(first);

						// Deleted for good: no link, and its sheet says so.
						await move((can, ctx) => can.removeWorkspace({ workspace: first }, ctx));
						await tidy(0);
						await home();
						await browser.click("[data-tung-more]");
						await browser.wait(there(done(1)));
						assert.equal(await browser.evaluate(there(`${done(1)} a`)), false);
						await browser.click(`${done(1)} button`);
						await browser.wait(there("[data-tung-session-gone]"));
						assert.equal(await browser.evaluate(there("[data-tung-piece-session]")), false);
						await shot("deleted");
						assert.deepEqual(browser.errors, []);
						assert.deepEqual(faults(server.errors), []);
					} finally {
						await close();
					}
				},
			);
});

const moveOf = (place: unknown) => withTicks(place as never, "move" as never) as unknown as Move;
type Move = {
	archiveWorkspace(args: { workspace: WorkspaceId; archived: boolean }, ctx: never): Promise<unknown>;
	removeWorkspace(args: { workspace: WorkspaceId }, ctx: never): Promise<unknown>;
};
