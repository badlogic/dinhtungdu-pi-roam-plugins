// The quiet line about what was done with sessions, however long their names: icon, words and Undo on one row, on a phone
// of 390 and of 420 and on a desktop, with Studio and without. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// TASKS_SHOTS=<folder> keeps the screenshots, TASKS_WEBKIT=<folder of playwright-core> measures the same in WebKit.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import type { Did } from "../contract.ts";
import { Lines } from "../lines.ts";
import { write } from "./write.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const LONG = "Tasks: no conversation row in the sidebar, and the project's own marked while it is open";

/** Each line as it stands: whether it is one row, and where its parts are. */
const MEASURE = `(() => {
	const box = (element) => element.getBoundingClientRect();
	const middle = (element) => { const { top, bottom } = box(element); return (top + bottom) / 2; };
	const answer = box(document.querySelector("[data-composer-field]"));
	return [...document.querySelectorAll("[data-tung-did]")].map((said) => {
		const line = said.firstElementChild;
		const [icon, words] = line.children;
		const undo = line.querySelector("[data-tung-undo]");
		const range = document.createRange();
		if (undo !== null) range.selectNodeContents(undo);
		const first = words.querySelector("span");
		// Over 44px, but for what two in a row share.
		const hit = undo === null ? null : [-20, -16, 16, 20].map((off) => {
			const { left, right } = box(undo);
			const found = document.elementFromPoint((left + right) / 2, middle(undo) + off)?.closest("[data-tung-undo]");
			return Math.abs(off) === 16 ? found === undo : found != null;
		});
		return {
			did: said.dataset.tungDid,
			text: words.textContent,
			top: box(line).top,
			height: box(line).height,
			icon: box(icon).width,
			sameInk: getComputedStyle(icon).color === getComputedStyle(words).color && getComputedStyle(icon).fill === getComputedStyle(words).color,
			offMiddle: Math.max(...[...line.children].map((part) => Math.abs(middle(part) - middle(line)))),
			offBaseline: undo === null ? 0 : Math.abs(range.getBoundingClientRect().bottom - (() => { const r = document.createRange(); r.selectNodeContents(first); return r.getBoundingClientRect().bottom; })()),
			start: box(icon).left - box(said.parentElement).left,
			end: undo === null ? 0 : box(said.parentElement).right - range.getBoundingClientRect().right,
			toField: undo === null ? 0 : answer.right - range.getBoundingClientRect().right,
			room: undo === null ? 0 : box(undo).left - box(words).right,
			hit,
		};
	});
})()`;
type Measured = {
	did: string;
	text: string;
	top: number;
	height: number;
	icon: number;
	sameInk: boolean;
	offMiddle: number;
	offBaseline: number;
	start: number;
	end: number;
	toField: number;
	room: number;
	hit: boolean[] | null;
};

const SIZES = [
	["390", { ...PHONE, width: 390 }],
	["420", { ...PHONE, width: 420 }],
	["desktop", DESKTOP],
] as const;

describe("a quiet line in the chat", { concurrency: 2 }, () => {
	for (const beside of ["", "studio"])
		it(
			`is one row however long the name${beside === "" ? "" : `, with ${beside}`}`,
			{ skip: BROWSER_SKIP, timeout: 45_000 },
			async ({ signal }) => {
				const page = await openPage(
					{
						plugins: [
							at("../"),
							at("../../worktrees/"),
							...(beside === "" ? [] : [at(`../../${beside}/`)]),
							TEST_MODEL_PROVIDER,
						],
						as: owner,
						viewport: SIZES[0][1],
						colorScheme: "light",
					},
					context,
				);
				const { browser, server } = page;
				let closed: Promise<void> | undefined;
				const close = () => {
					closed ??= page.close(context);
					return closed;
				};
				signal.addEventListener("abort", () => void close());
				try {
					const chat = await server.host.root(async (ctx) => {
						const things = await ctx.get(Things, {});
						const pi = await things.pi({}, ctx);
						const provider = await testModelProvider(
							server,
							{ workspace: pi, by: page.as, script: ["All in order."] },
							context,
						);
						const by = { kind: "person", person: page.as.person } as const;
						const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
						const { workspace: project } = await makeWorkspace(
							things,
							Project,
							{ workspace: pi, name: "Shop", input: { folder: "/tmp", model }, by },
							ctx,
						);
						const made = async (name: string) =>
							(await makeWorkspace(things, SessionWorkspace, { workspace: project, name, input: {}, by }, ctx))
								.workspace;
						return { project, chat: await made("Look after it"), named: await made(LONG) };
					}, context);
					await page.open(`/at/w/${chat.chat}?app=${CodingApp}`);
					await browser.wait(`document.querySelector("[data-message]") !== null`);
					await write(browser, "How does it look?");
					await browser.click("[data-composer-send]");
					await browser.wait(`document.body.textContent.includes("All in order.")`);
					const one = (session: string, name: string, was = "") => ({
						session,
						parent: chat.project,
						name,
						was,
					});
					// Three in the Archive, as far as the page knows; one that is there under its new name.
					const lines: Did[] = [
						{ did: "archived", finished: true, sessions: [one("gone", LONG)] },
						{ did: "archived", finished: true, sessions: ["a", "b", "c"].map((id) => one(id, id)) },
						{ did: "renamed", finished: false, sessions: [one(chat.named, LONG, `Untitled, ${LONG}`)] },
						{ did: "restored", finished: false, sessions: [one("gone", LONG)] },
						{ did: "stopped", finished: false, sessions: [one("gone", LONG)] },
						{ did: "told", finished: false, sessions: [one("gone", LONG)] },
					];
					await server.host.root(async (ctx) => {
						const into = await ctx.get(Lines, { session: sessionOf(chat.chat as WorkspaceId) });
						for (const [nth, data] of lines.entries()) await into.write({ id: `line:${nth}`, data }, ctx);
					}, context);
					await browser.wait(
						`document.querySelectorAll("[data-tung-did]").length === 6 && document.querySelectorAll("[data-tung-undo]").length === 3`,
					);
					const check = (measured: readonly Measured[], where: string, engine: string) => {
						for (const line of measured) {
							const about = `${engine} at ${where}, ${JSON.stringify(line)}`;
							assert.equal(line.height, 28, about);
							assert.equal(line.icon, 16, about);
							assert.ok(line.sameInk, about);
							assert.ok(line.offMiddle <= 0.6 && line.offBaseline <= 0.6, about);
							assert.ok(Math.abs(line.start) < 0.6 && Math.abs(line.end) < 0.6, about);
							if (where !== "desktop") assert.ok(Math.abs(line.toField) < 0.6, about);
							assert.ok(line.room >= 0, about);
							assert.ok(line.hit === null || line.hit.every(Boolean), `44 to press: ${about}`);
						}
						for (const [nth, line] of measured.entries())
							if (nth > 0) assert.ok(line.top - (measured[nth - 1] as Measured).top <= 36.5, "close together");
						assert.deepEqual(
							measured.slice(0, 2).map(({ text }) => text),
							[`Archived “${LONG}”`, "Archived 3 sessions"],
						);
					};
					const shot = (where: string) => join(process.env.TASKS_SHOTS ?? "", `line-${where}${beside}`);
					for (const [where, viewport] of SIZES) {
						await browser.size(viewport);
						await browser.colorScheme(where === "420" ? "dark" : "light");
						await new Promise((resolve) => setTimeout(resolve, 600));
						if (process.env.TASKS_SHOTS !== undefined) await browser.screenshot(`${shot(where)}.png`);
						check((await browser.evaluate(MEASURE)) as Measured[], where, "Chromium");
						assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
					}
					assert.deepEqual(browser.errors, []);
					if (process.env.TASKS_WEBKIT === undefined) return;
					const { default: playwright } = await import(join(process.env.TASKS_WEBKIT, "index.js"));
					const webkit = await playwright.webkit.launch();
					try {
						const kept = await browser.evaluate("JSON.stringify({ ...localStorage })");
						const { width, height } = SIZES[0][1];
						const other = await webkit.newContext({
							bypassCSP: true,
							viewport: { width, height },
							hasTouch: true,
							isMobile: true,
						});
						await other.addInitScript(
							`for (const [key, value] of Object.entries(${kept})) localStorage.setItem(key, value);`,
						);
						const tab = await other.newPage();
						await tab.goto(`${page.origin}/at/w/${chat.chat}?app=${CodingApp}`);
						await tab.locator("[data-tung-undo]").nth(2).waitFor();
						for (const [where, { width, height }] of SIZES.slice(0, 2)) {
							await tab.setViewportSize({ width, height });
							await tab.waitForTimeout(600);
							if (process.env.TASKS_SHOTS !== undefined)
								await tab.screenshot({ path: `${shot(where)}-webkit.png` });
							check(await tab.evaluate(MEASURE), where, "WebKit");
						}
					} finally {
						await webkit.close();
					}
				} finally {
					await close();
				}
			},
		);
});
