// A shop whose sessions work in worktrees, on the tests' own GitHub (`hub.ts`): its first session with one commit done,
// on a page of the size asked for. What the tests of a pull request's screens start from.
import { execFile } from "node:child_process";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import {
	callAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { Hub } from "./hub.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
export const BESIDE = process.env.WORKTREES_BESIDE?.split(",") ?? [];
const START = "[data-coding-start-composer]";
const SWITCH = "[data-tung-worktree-start]";
export const CHIP = "[data-tung-worktree]";
export const SHEET = '[data-tung-worktree-sheet="tree"]';

export const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
export const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
export const sheetSays = (text: string) =>
	`(document.querySelector(${JSON.stringify(SHEET)})?.textContent.includes(${JSON.stringify(text)}) === true)`;
export const step = (name: string) => `[data-tung-worktree-step="${name}"]`;

export const git = async (cwd: string, ...args: string[]) =>
	(await promisify(execFile)("git", ["-C", cwd, ...args])).stdout.trim();

export const commit = (file: string, words: string) =>
	callAnswer("bash", { command: `echo ${file} > ${file}; git add -A; git commit -qm '${words}'` });

type Script = Parameters<typeof testModelProvider>[1]["script"];

type More = {
	/** How much the agent thinks; what it is set to stands in the message box's row then. */
	readonly thinking?: "off" | "medium";
	/** Other plugins on the page, beside those of `WORKTREES_BESIDE`. */
	readonly beside?: readonly string[];
};

/** Opens it, its first session through; `script`: what the agent does and says after that. */
export async function openShop(size: "desktop" | "phone", script: Script = [], base = "main", more: More = {}) {
	const { thinking = "off", beside = [] } = more;
	const top = await realpath(await mkdtemp(join(tmpdir(), "worktrees-pull-page-")));
	const shop = join(top, "shop");
	await git(top, "init", "-q", "-b", base, shop);
	await git(shop, "config", "user.name", "Ann");
	await git(shop, "config", "user.email", "ann@example.com");
	await writeFile(join(shop, "cart.ts"), "1\n");
	await git(shop, "add", ".");
	await git(shop, "commit", "-qm", "The shop");
	const hub = new Hub(top, shop);
	const { PATH } = process.env;
	process.env.PATH = hub.path;
	const viewport = size === "desktop" ? DESKTOP : PHONE;
	const others = [...new Set([...BESIDE, ...beside])].map((name) =>
		fileURLToPath(new URL(`../../${name}/`, import.meta.url)),
	);
	const page = await openPage(
		{ plugins: [ROOT, ...others, TEST_MODEL_PROVIDER], as: owner, viewport, colorScheme: "dark" },
		context,
	);
	const { browser, server } = page;
	const close = async () => {
		await page.close(context);
		process.env.PATH = PATH;
		await rm(top, { recursive: true, force: true });
	};
	/** Presses what is in a sheet once the sheet has come to rest: it grows as GitHub answers. */
	const press = async (selector: string) => {
		await browser.wait(there(selector));
		await browser.settled(SHEET);
		await browser.click(selector);
	};
	const openSheet = async () => {
		await browser.wait(`!${there("[data-tung-worktree-sheet]")}`);
		await browser.click(CHIP);
		await browser.wait(there(SHEET));
	};
	const closeSheet = async () => {
		await browser.escape();
		await browser.wait(`!${there("[data-tung-worktree-sheet]")}`);
	};
	/** Keeps a picture of the page as `WORKTREES_SHOTS` asks. */
	const shot = async (name: string, wait = 900) => {
		if (process.env.WORKTREES_SHOTS === undefined) return;
		await new Promise((resolve) => setTimeout(resolve, wait));
		await browser.screenshot(join(process.env.WORKTREES_SHOTS, `pull-${name}-${size}.png`));
	};
	try {
		const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		const provider = await testModelProvider(
			server,
			{
				workspace: pi,
				by: page.as,
				script: [commit("pay.ts", "Add Apple Pay to the cart"), "Apple Pay works.", ...script],
			},
			context,
		);
		const project = await server.host.root(async (ctx) => {
			const { workspace } = await makeWorkspace(
				await ctx.get(Things, {}),
				Project,
				{
					workspace: pi,
					name: "Shop",
					input: {
						folder: shop,
						model: { provider, model: ids.model(thinking === "off" ? "faux-1" : "faux-thinking"), thinking },
					},
					by: { kind: "person", person: page.as.person },
				},
				ctx,
			);
			return workspace;
		}, context);
		await page.open(`/at/w/${project}?app=${CodingApp}`);
		await browser.wait(there(`${START} ${SWITCH}`));
		await browser.click(SWITCH);
		await browser.wait(there(`${SWITCH}[data-tung-worktree-start="on"]`));
		await browser.type(`${START} [data-message]`, "Add Apple Pay");
		await browser.click(`${START} [data-composer-send]`);
		await browser.wait(says("Apple Pay works."));
		await browser.wait(`(document.querySelector("${CHIP}")?.dataset.tungWorktree ?? "") !== ""`);
		const name = await browser.evaluate<string>(`document.querySelector("${CHIP}").dataset.tungWorktree`);
		const tree = join(top, ".worktrees/shop", name);
		const open = (path: string) => page.open(`${path}?app=${CodingApp}`);
		return { browser, server, hub, shop, tree, project, open, press, openSheet, closeSheet, shot, close };
	} catch (error) {
		await close();
		throw error;
	}
}

/** What is wrong with how the open sheet is laid out, in words; `[]`: nothing. */
export const FAULTS = `(() => {
	const sheet = [...document.querySelectorAll('[data-tung-worktree-sheet]')].at(-1);
	const faults = [];
	const name = (each) => (each.textContent.trim() || each.outerHTML).slice(0, 60);
	const box = (each) => each.getBoundingClientRect();
	const phone = innerWidth < 768;
	if (document.documentElement.scrollWidth > innerWidth) faults.push("the page scrolls sideways");
	if (sheet.scrollWidth > sheet.clientWidth) faults.push("the sheet scrolls sideways");
	for (const each of sheet.querySelectorAll("*")) {
		if (getComputedStyle(each).textOverflow === "ellipsis" && each.scrollWidth > each.clientWidth && !each.closest("[data-tung-worktree-standing]"))
			faults.push("cut off: " + name(each));
		if (box(each).right > box(sheet).right + 0.5 || box(each).left < box(sheet).left - 0.5) faults.push("sticks out: " + name(each));
	}
	// Not in the question before a delete: Pi's own sheet, whose buttons Studio lets answer past their edges.
	const own = sheet.dataset.tungWorktreeSheet !== "leave";
	for (const each of sheet.querySelectorAll("button, [data-tung-worktree-mood]"))
		if (own && phone && box(each).height < 44) faults.push("too low for a finger: " + name(each));
	const main = [...sheet.querySelectorAll("button")].filter((each) => /_next/.test(each.className));
	if (main.length > 1) faults.push("more than one main button");
	if (main[0] && (box(main[0]).bottom > innerHeight || box(main[0]).top < 0)) faults.push("the main button is out of sight");
	// Each sign beside the middle of its words' first line, and all words beginning where the name does.
	const firstLine = (within) => {
		const walk = document.createTreeWalker(within, NodeFilter.SHOW_TEXT);
		if (!walk.nextNode()) return;
		const range = document.createRange();
		range.selectNodeContents(walk.currentNode);
		return range.getClientRects()[0];
	};
	const start = firstLine(sheet).left;
	for (const each of sheet.querySelectorAll("[data-tung-worktree-standing] > *")) {
		const words = firstLine(each);
		if (Math.abs(words.left - start) > 1) faults.push("begins at " + words.left + ", not " + start + ": " + name(each));
		const sign = each.matches("[data-tung-worktree-mood]") ? undefined : each.querySelector("svg");
		if (!sign) continue;
		const off = (box(sign).top + box(sign).bottom - words.top - words.bottom) / 2;
		if (Math.abs(off) > 1.25) faults.push("its sign is off by " + off + ": " + name(each));
	}
	return faults;
})()`;
