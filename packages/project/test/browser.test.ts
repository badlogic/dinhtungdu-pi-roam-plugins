// A list of tasks as a person meets it: made in a project, two tasks added and started, each done by a session in its own
// copy, both changing the same line, both on main at the end. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// PROJECT_SHOTS=<folder> keeps screenshots, PROJECT_BESIDE=studio runs it with other plugins on.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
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

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.PROJECT_BESIDE?.split(",") ?? []).map((name) => at(`../../${name}/`));
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const group = (state: string) => `[data-tung-tasks-group="${state}"]`;

/** What every task's session does, by how many answers it gave: write, finish; at a conflict keep both, finish again. */
const DOES = [
	callAnswer("bash", {
		command: 'echo "$(git branch --show-current)" >> cart.txt; git add -A; git commit -qm "Change the cart"; sleep 1',
	}),
	callAnswer("codemode", {
		code: 'return await tools.tung__project__tasks__finish({ note: "The cart has a new line." });',
	}),
	callAnswer("bash", {
		command:
			"git fetch -q; git rebase origin/main || { grep -v '^[<=>]' cart.txt > both; mv both cart.txt; git add -A; GIT_EDITOR=true git rebase --continue; }",
	}),
	callAnswer("codemode", {
		code: 'return await tools.tung__project__tasks__finish({ note: "The cart has a new line, next to the other one." });',
	}),
	"All done.",
];

it("works through a list by itself, and lands what two sessions did at once", { skip: BROWSER_SKIP }, async () => {
	const top = await realpath(await mkdtemp(join(tmpdir(), "project-page-")));
	const shop = join(top, "shop");
	const git = async (cwd: string, ...args: string[]) =>
		(await promisify(execFile)("git", ["-C", cwd, ...args])).stdout.trim();
	await mkdir(shop);
	await git(shop, "init", "-q", "-b", "main");
	await git(shop, "config", "user.name", "Ann");
	await git(shop, "config", "user.email", "ann@example.com");
	await writeFile(join(shop, "cart.txt"), "first\n");
	await git(shop, "add", ".");
	await git(shop, "commit", "-qm", "The shop");
	await git(top, "clone", "-q", "--bare", shop, "shared.git");
	await git(shop, "remote", "add", "origin", join(top, "shared.git"));
	await git(shop, "fetch", "-q");
	const page = await openPage(
		{
			plugins: [at("../"), at("../../worktrees/"), ...BESIDE, TEST_MODEL_PROVIDER],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "dark",
		},
		context,
	);
	const { browser, server } = page;
	const shot = async (name: string) => {
		if (process.env.PROJECT_SHOTS === undefined) return;
		await new Promise((resolve) => setTimeout(resolve, 900));
		await browser.screenshot(join(process.env.PROJECT_SHOTS, `${name}.png`));
	};
	try {
		const project = await server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const provider = await testModelProvider(server, { workspace: pi, by: page.as, script: DOES }, context);
			const { workspace } = await makeWorkspace(
				things,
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

		// From Coding: the project, then its tasks, by the button under the message box.
		await page.open(`/?app=${CodingApp}`);
		const row = `[data-coding-row="${project}"]`;
		await browser.wait(there(row));
		await browser.click(`${row} [data-coding-row-name]`);
		await browser.wait(there("[data-coding-start-composer]"));
		await browser.wait(there("[data-tung-tasks-open]"));
		await shot("start-desktop");
		await browser.click("[data-tung-tasks-open]");
		await browser.wait(there("[data-tung-tasks]"));
		await browser.wait(says("Nothing to do yet."));
		await shot("empty-desktop");

		for (const title of ["Add Apple Pay", "Show the total"]) {
			await browser.click("[data-tung-tasks-add]");
			await browser.wait(there("[data-tung-tasks-title]"));
			await browser.type("[data-tung-tasks-title]", title);
			await browser.click("[data-tung-tasks-save]");
			await browser.wait(`!${there("[data-tung-tasks-title]")}`);
		}
		await browser.wait(`document.querySelectorAll('${group("waiting")} [data-tung-task]').length === 2`);
		await shot("paused-desktop");
		await browser.click("[data-tung-tasks-run]");
		await browser.wait(`document.querySelectorAll('${group("working")} [data-tung-task]').length === 2`);
		await shot("working-desktop");
		await browser.wait(`document.querySelectorAll('${group("done")} [data-tung-task]').length === 2`);
		await shot("done-desktop");

		// Both are on main, in the project's folder too, and neither lost the other's line.
		const cart = (await readFile(join(shop, "cart.txt"), "utf8")).trim().split("\n");
		assert.equal(cart.length, 3, cart.join(" | "));
		assert.equal(cart.filter((line) => line.startsWith("pi/")).length, 2);
		assert.equal(await git(shop, "rev-parse", "main"), await git(shop, "rev-parse", "origin/main"));
		assert.equal(await git(shop, "status", "--porcelain"), "");

		await browser.size(PHONE);
		await browser.reload();
		await browser.wait(there(group("done")));
		await shot("done-phone");
		await browser.click("[data-tung-task]");
		await browser.wait(there("[data-tung-task-session]"));
		await shot("task-phone");
		await browser.click("[data-tung-task-session]");
		await browser.wait(says("All done."));
		await shot("session-phone");
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(server.errors, []);
	} finally {
		await page.close(context);
		await rm(top, { recursive: true, force: true });
	}
});
