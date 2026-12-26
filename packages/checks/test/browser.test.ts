// The checks as a person meets them: found under +, named with a press, run, and left to the agent as a goal. Skipped
// without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; CHECKS_SHOTS=<folder> keeps screenshots, CHECKS_BESIDE=studio runs
// it with other plugins on.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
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
import { faults } from "./faults.ts";
import { at, shop } from "./shop.ts";

const BESIDE = (process.env.CHECKS_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const START = "[data-coding-start-composer]";
const SESSION = "[data-coding-session]";
const MARK = "[data-tung-checks]";
const marked = (standing: string) => there(`[data-tung-checks="${standing}"]`);
const PANE = "[data-tung-checks-pane]";
/** The pane's entry in the session's + menu. */
const ENTRY = `[data-coding-add-item="tung.checks.pane"]`;

const fix = (n: number) => callAnswer("bash", { command: `sleep 2; echo ${n} > total.txt` });

async function open(script: Parameters<typeof testModelProvider>[1]["script"]) {
	const folder = await shop();
	const page = await openPage(
		{
			plugins: [at("../"), ...BESIDE, TEST_MODEL_PROVIDER],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "dark",
		},
		context,
	);
	const { browser, server } = page;
	const project = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
		const { workspace } = await makeWorkspace(
			things,
			Project,
			{
				workspace: pi,
				name: "Shop",
				input: { folder: folder.root, model: { provider, model: ids.model("faux-1"), thinking: "off" } },
				by: { kind: "person", person: page.as.person },
			},
			ctx,
		);
		return workspace;
	}, context);
	return {
		folder,
		browser,
		page,
		shot: async (name: string) => {
			if (process.env.CHECKS_SHOTS === undefined) return;
			await new Promise((resolve) => setTimeout(resolve, 900));
			await browser.screenshot(join(process.env.CHECKS_SHOTS, `${name}.png`));
		},
		/** From Coding's sidebar into a new session of the project, as a person gets there. */
		begin: async (words: string) => {
			await page.open(`/?app=${CodingApp}`);
			const row = `[data-coding-row="${project}"]`;
			await browser.wait(there(row));
			await browser.click(`${row} [data-coding-row-name]`);
			// The start of the project, not of the page it was gone to from.
			await browser.wait(`document.querySelector("${START}")?.textContent.includes("Shop") === true`);
			await browser.type(`${START} [data-message]`, words);
			await browser.click(`${START} [data-composer-send]`);
			await browser.wait(there(`${SESSION} [data-message]`));
		},
		send: async (words: string) => {
			await browser.type(`${SESSION} [data-message]`, words);
			await browser.click(`${SESSION} [data-composer-send]`);
		},
		end: async () => {
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(faults(server.errors), []);
		},
		close: async () => {
			await page.close(context);
			await folder.gone();
		},
	};
}

it("names the checks, runs them, and has the agent go on until they pass", { skip: BROWSER_SKIP }, async () => {
	const { browser, folder, shot, begin, end, close } = await open([
		"The total is wrong.",
		"It is 3 now.",
		fix(3),
		"Now it really is 3.",
		"Fine.",
	]);
	try {
		await begin("Look at the shop");
		await browser.wait(says("The total is wrong."));
		assert.equal(await browser.evaluate(there(MARK)), false, "no mark before there are commands");
		await browser.click("[data-coding-add]");
		await browser.wait(there(ENTRY));
		await shot("menu-desktop");
		await browser.click(ENTRY);
		await browser.click("[data-tung-checks-begin]");
		await browser.wait(`document.querySelector("[data-tung-checks-commands]")?.value === "npm run check\\nnpm test"`);
		await shot("setup-desktop");
		await browser.click("[data-tung-checks-use]");
		await browser.wait(marked("unknown"));
		await shot("unknown-desktop");
		await browser.click("[data-tung-checks-run]");
		await browser.wait(marked("failed"));
		await browser.wait(says("expected 3, got 2"));
		assert.equal(await browser.text(MARK), "Failed");
		await shot("failed-desktop");

		// Failing, the goal at hand is that they pass; any other is typed over it.
		await browser.click("[data-tung-goal-begin]");
		assert.equal(
			await browser.evaluate('document.querySelector("[data-tung-goal-text]").value'),
			"The commands pass.",
		);
		await browser.evaluate('document.querySelector("[data-tung-goal-text]").select()');
		await browser.call("Input.insertText", { text: "The total is 3, and the tests say so." });
		await browser.click("[data-tung-goal-start]");
		await browser.wait(there('[data-tung-goal="going"]'));
		await browser.wait(there('[data-tung-said="again"]'));
		await shot("going-desktop");
		await browser.wait(there('[data-tung-goal="reached"]'));
		await browser.wait(marked("passed"));
		await browser.wait(says("Now it really is 3."));
		assert.equal(await browser.evaluate(says("This is a goal: work on it")), false, "only the person's own words");
		await shot("reached-desktop");

		await folder.write("4\n");
		await browser.wait(marked("stale"));
		await shot("stale-desktop");
		await folder.write("3\n");
		await browser.wait(marked("passed"));
		await browser.click("[data-tung-checks-edit]");
		await browser.wait(there("[data-tung-checks-setup]"));
		await shot("edit-desktop");
		await end();
	} finally {
		await close();
	}
});

it("shows what an agent proposes and the checks on a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser, folder, shot, begin, end, close } = await open([
		callAnswer("codemode", {
			code: `return await tools.tung__checks__propose({ commands: ["npm run check", "npm test"] });`,
		}),
		"These two say whether the shop works.",
		"Fine.",
		fix(3),
		"It is 3.",
	]);
	try {
		await browser.size(DESKTOP);
		await begin("Suggest checks");
		await browser.wait(says("These two say whether the shop works."));
		await browser.wait(there("[data-tung-checks-accept]"));
		await shot("proposal-desktop");
		await browser.size(PHONE);
		await shot("proposal-phone");
		assert.equal(await browser.evaluate(there(MARK)), false, "nothing changes before a yes");
		// The way there without a proposal: + over the conversation, or with Studio the session's name.
		const named = await browser.evaluate<boolean>(there("[data-studio-title]"));
		await browser.settled(named ? "[data-studio-title]" : "[data-coding-add]");
		await browser.click(named ? "[data-studio-title]" : "[data-coding-add]");
		const entry = named ? "[data-found]" : ENTRY;
		await browser.wait(`(() => {
			const rows = [...document.querySelectorAll('[role="dialog"] button')];
			rows.find((row) => row.textContent.trim() === "Proof")?.setAttribute("data-found", "");
			return document.querySelector(${JSON.stringify(entry)}) !== null;
		})()`);
		await shot("menu-phone");
		await browser.click(entry);
		await browser.wait(there(`${PANE} [data-tung-checks-accept]`));
		await shot("proposed-phone");
		await browser.click(`${PANE} [data-tung-checks-dismiss]`);
		await browser.click(`${PANE} [data-tung-checks-begin]`);
		await browser.wait(there(`${PANE} [data-tung-checks-use]`));
		await browser.wait(`document.querySelector("[data-tung-checks-commands]").value !== ""`);
		await shot("setup-phone");
		await browser.click(`${PANE} [data-tung-checks-use]`);
		await browser.wait(there('[data-tung-checks-standing="unknown"]'));
		await browser.back();
		await browser.wait(there("[data-tung-checks-settled]"));
		await browser.wait(marked("unknown"));
		await shot("chat-phone");
		await browser.click(MARK);
		await browser.wait(there(PANE));
		await browser.click("[data-tung-checks-run]");
		await browser.wait(there('[data-tung-checks-standing="failed"]'));
		await shot("failed-phone");
		await browser.click("[data-tung-goal-begin]");
		await browser.wait(there("[data-tung-goal-text]"));
		await shot("goal-phone");
		await browser.click("[data-tung-goal-start]");
		await browser.wait(there('[data-tung-goal="reached"]'));
		await shot("reached-phone");
		assert.equal((await folder.git("status", "--porcelain")).trim(), "M total.txt");
		await browser.back();
		await browser.wait(marked("passed"));
		const send = await browser.box(
			`${SESSION} [data-composer-send], ${SESSION} [data-composer] button[type="submit"]`,
		);
		const mark = await browser.box(MARK);
		// All is well: a tick, no word, a finger's size.
		assert.equal(await browser.text(MARK), "");
		assert.deepEqual([mark.width, mark.height], [36, 36]);
		assert.ok(mark.x + mark.width <= send.x + 1, `the mark stands before Send: ${JSON.stringify([mark, send])}`);
		await shot("passed-phone");
		await end();
	} finally {
		await close();
	}
});
