// A pull request as a person meets it, on a desktop or on a phone (a test file each, side by side): chosen in the worktree's sheet, opened, a failing
// check and a comment sent to the agent, merged with a press; and what the sheet says where `gh` is missing. GitHub is
// the tests' own (`hub.ts`). Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; WORKTREES_SHOTS=<folder> keeps
// screenshots, WORKTREES_BESIDE=studio runs it with other plugins on.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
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
const BESIDE = (process.env.WORKTREES_BESIDE?.split(",") ?? []).map((name) =>
	fileURLToPath(new URL(`../../${name}/`, import.meta.url)),
);
const START = "[data-coding-start-composer]";
const SWITCH = "[data-tung-worktree-start]";
const CHIP = "[data-tung-worktree]";
const SHEET = '[data-tung-worktree-sheet="tree"]';
const step = (name: string) => `[data-tung-worktree-step="${name}"]`;
const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const sheetSays = (text: string) =>
	`document.querySelector(${JSON.stringify(SHEET)})?.textContent.includes(${JSON.stringify(text)}) === true`;

export function walk(size: "desktop" | "phone"): void {
	const viewport = size === "desktop" ? DESKTOP : PHONE;
	it(`takes work to main through a pull request, on a ${size}`, { skip: BROWSER_SKIP }, async () => {
		const top = await realpath(await mkdtemp(join(tmpdir(), "worktrees-pull-page-")));
		const shop = join(top, "shop");
		const git = async (cwd: string, ...args: string[]) =>
			(await promisify(execFile)("git", ["-C", cwd, ...args])).stdout.trim();
		await git(top, "init", "-q", "-b", "main", shop);
		await git(shop, "config", "user.name", "Ann");
		await git(shop, "config", "user.email", "ann@example.com");
		await writeFile(join(shop, "cart.ts"), "1\n");
		await git(shop, "add", ".");
		await git(shop, "commit", "-qm", "The shop");
		const hub = new Hub(top, shop);
		const { PATH } = process.env;
		process.env.PATH = hub.path;
		const page = await openPage(
			{ plugins: [ROOT, ...BESIDE, TEST_MODEL_PROVIDER], as: owner, viewport, colorScheme: "dark" },
			context,
		);
		const { browser, server } = page;
		const shot = async (name: string) => {
			if (process.env.WORKTREES_SHOTS === undefined) return;
			await new Promise((resolve) => setTimeout(resolve, 900));
			await browser.screenshot(join(process.env.WORKTREES_SHOTS, `pull-${name}-${size}.png`));
		};
		const commit = (file: string, words: string) =>
			callAnswer("bash", { command: `echo ${file} > ${file}; git add -A; git commit -qm '${words}'` });
		const openSheet = async () => {
			await browser.wait(`!${there("[data-tung-worktree-sheet]")}`);
			await browser.click(CHIP);
			await browser.wait(there(SHEET));
		};
		const closeSheet = async () => {
			await browser.escape();
			await browser.wait(`!${there("[data-tung-worktree-sheet]")}`);
		};
		try {
			const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
			const provider = await testModelProvider(
				server,
				{
					workspace: pi,
					by: page.as,
					script: [
						commit("pay.ts", "Add Apple Pay to the cart"),
						"Apple Pay works.",
						commit("test.ts", "Test it with a wallet"),
						"The check is fixed.",
						"The button stays black: that is Apple's rule.",
					],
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
						input: { folder: shop, model: { provider, model: ids.model("faux-1"), thinking: "off" } },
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

			// As ever, until someone chooses otherwise: straight to main.
			hub.uninstall();
			await openSheet();
			await browser.wait(there("[data-tung-worktree-land]"));
			await shot("main");
			await browser.click('[data-tung-worktree-goes="main"]');
			await browser.wait(says("Open a pull request"));
			await shot("choice");
			await browser.click(
				'[data-pick-option="pull"], [role="menuitemradio"]:last-child, [role="option"]:last-child',
			);
			await browser.wait(there('[data-tung-worktree-goes="pull"]'));
			await browser.wait(sheetSays("Pull requests need GitHub's program gh on this session's machine"));
			assert.equal(await browser.evaluate(there("[data-tung-worktree-land]")), false);
			await shot("no-gh");
			await closeSheet();

			hub.install();
			hub.keep({ check: "running", status: "UNSTABLE" });
			await openSheet();
			await browser.wait(there(step("open")));
			await shot("ready");
			await browser.click(step("open"));
			await browser.wait(sheetSays("#12: Add Apple Pay to the cart"));
			await browser.wait(sheetSays("1 of 2 checks still running."));
			assert.equal(
				await browser.evaluate(`document.querySelector("[data-tung-worktree-pull]").href`),
				"https://github.com/ann/shop/pull/12",
			);
			assert.equal(
				await browser.evaluate(there(`li ${step("merge")}`)),
				true,
				"a row, not the one thing to do next",
			);
			await shot("running");
			assert.equal(await git(hub.shared, "log", "--format=%s", "main"), "The shop");
			await closeSheet();

			hub.keep({ check: "failed" });
			await openSheet();
			await browser.wait(sheetSays("A check failed: test."));
			await shot("failed");
			await browser.click(step("checks"));
			await browser.wait(says("The check is fixed."));
			assert.equal(await browser.evaluate(says("https://github.com/ann/shop/actions/runs/7/job/8")), true);

			await openSheet();
			await browser.wait(sheetSays("1 commit not in #12 yet."));
			hub.keep({
				check: "passed",
				status: "BLOCKED",
				inline: [{ id: 3, user: { login: "ben" }, path: "pay.ts", line: 1, body: "Could it be blue?" }],
			});
			await browser.click(step("more"));
			await browser.wait(sheetSays("A new comment from ben."));
			await browser.wait(sheetSays("It waits for a review."));
			assert.equal(await browser.evaluate(there(step("merge"))), false, "GitHub doesn't allow it");
			await shot("comment");
			await browser.click(step("comments"));
			await browser.wait(says("The button stays black"));
			assert.equal(await browser.evaluate(says("Could it be blue?")), true);

			hub.keep({ status: "CLEAN" });
			await openSheet();
			await browser.wait(there(step("merge")));
			assert.equal(await browser.evaluate(sheetSays("A new comment")), false, "the agent has it");
			await shot("merge");
			await browser.click(step("merge"));
			await browser.wait(sheetSays("It is merged."));
			await browser.wait(sheetSays("Nothing here that main doesn't have."));
			await shot("merged");
			assert.equal(await git(hub.shared, "log", "-1", "--format=%s", "main"), "Add Apple Pay to the cart (#12)");
			assert.equal(await readFile(join(shop, "test.ts"), "utf8"), "test.ts\n");
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(server.errors, []);
		} finally {
			await page.close(context);
			process.env.PATH = PATH;
			await rm(top, { recursive: true, force: true });
		}
	});
}
