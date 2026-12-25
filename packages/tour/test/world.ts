// What the browser tests share: a page with a session on a changed repository, the Tour pane found the way a person
// finds it, and screenshots. TOUR_SHOTS=<folder> keeps those, TOUR_BESIDE=studio,selection runs it with other plugins on.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { located } from "./shop.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.TOUR_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));

export const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
export const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
export const shows = (state: string | number) => there(`[data-tung-tour="${state}"]`);

const ROW = `[...document.querySelectorAll("[data-coding-sidebar] a, [data-coding-drawer] a, [data-coding-rail] a")].find((a) => a.textContent.includes("Apple Pay"))`;
const OPENS = `${ROW} !== undefined`;
const ITEM = `(document.querySelector('[data-coding-add-item="tung.tour.pane"]') ?? [...document.querySelectorAll('[role="dialog"] button')].find((button) => button.textContent.startsWith("Tour")))`;
export const TAB = `[...document.querySelectorAll("[data-coding-chip] :is([role=tab], button)")].find((tab) => tab.textContent.includes("Tour"))`;

/** The session "Apple Pay" on `folder`, open in a browser; its model answers `script` in turn. */
export async function opened(options: {
	readonly name: string;
	readonly folder: string;
	readonly script: readonly string[];
	readonly viewport: Viewport;
	readonly colorScheme: "light" | "dark";
}) {
	const { name, folder, script, viewport, colorScheme } = options;
	const page = await openPage(
		{ plugins: [at("../"), ...BESIDE, TEST_MODEL_PROVIDER], as: owner, viewport, colorScheme },
		context,
	);
	const { browser, server } = page;
	const shot = async (of: string) => {
		if (process.env.TOUR_SHOTS === undefined) return;
		await new Promise((resolve) => setTimeout(resolve, 900));
		await browser.screenshot(join(process.env.TOUR_SHOTS, `${name}-${of}.png`));
	};
	/** The pane, from the session's "+" menu; Studio has it behind the session's name on a phone. */
	const fromMenu = async (seen?: () => Promise<void>) => {
		await browser.wait(`${there("[data-coding-add]")} || ${there("[data-studio-title]")}`);
		const studio = !(await browser.evaluate(there("[data-coding-add]")));
		await browser.click(studio ? "[data-studio-title]" : "[data-coding-add]");
		await browser.wait(`(${ITEM} ?? null) !== null`);
		await seen?.();
		await browser.evaluate(`${ITEM}.click()`);
	};
	/** The page anew, with the pane shown again: a phone has the chat in front then, its tab may be gone. */
	const anew = async () => {
		await browser.reload();
		if (viewport.phone) {
			await browser.wait(there("[data-coding-session] [data-message]"));
			if (await browser.evaluate(`${TAB} !== undefined`)) await browser.evaluate(`${TAB}.click()`);
			else await fromMenu();
		}
		await browser.wait(there("[data-tung-tour]"));
	};
	try {
		await server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const by = { kind: "person", person: page.as.person } as const;
			const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const input = { model, location: await located(ctx, pi, folder) };
			await makeWorkspace(things, SessionWorkspace, { workspace: pi, name: "Apple Pay", input, by }, ctx);
		}, context);
		// From Coding's sidebar into the session.
		await page.open(`/?app=${CodingApp}`);
		if (viewport.phone) {
			await browser.wait(`${there("[data-coding-rail-open]")} || ${OPENS}`);
			if (!(await browser.evaluate(OPENS))) await browser.click("[data-coding-rail-open]");
		}
		await browser.wait(OPENS);
		await browser.evaluate(`${ROW}.click()`);
		await browser.wait(there("[data-coding-session] [data-message]"));
	} catch (error) {
		await page.close(context);
		throw error;
	}
	return { browser, server, shot, fromMenu, anew, close: () => page.close(context) };
}
