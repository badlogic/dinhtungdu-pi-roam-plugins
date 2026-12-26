// A project's home as a person meets it: say what is wanted, say yes to the pieces proposed, answer a question with a
// press, and find it all on main, though the pieces changed the same line. Skipped without PI_ROAM_BROWSER_TESTS=1 and
// CHROMIUM_BIN; TASKS_SHOTS=<folder> keeps screenshots, TASKS_BESIDE=studio runs it with other plugins on.
process.env.TASKS_GATHER_MS = "3000";

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { BACKGROUND_CONTEXT as context, ThingsList } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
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

import { type TasksId, TasksKind } from "../contract.ts";
import { Crew } from "../crew.ts";
import { faults } from "./faults.ts";
import { write } from "./write.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.TASKS_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const HOME = "[data-tung-home]";
const group = (state: string) => `[data-tung-group="${state}"]`;
const pieces = (state: string, count: number) =>
	`document.querySelectorAll('${group(state)} [data-tung-piece]').length === ${count}`;

/** As long as they are in real life. */
const BRIEF = `Add Apple Pay to the cart, over the card form, so that a person with a wallet on their phone pays in two taps and never types a card number.
- The button is Apple's own, in the size and the colour of the page it is on. It shows only where the browser says that there is a wallet with a card in it; anywhere else the cart looks as it does today.
- The total on Apple's sheet is the cart's own, with tax and shipping, and follows when either changes while the sheet is open.
- A payment that is refused goes back to the cart with what was in it, and says why in the bank's words.
- The card form stays as it is under it, for everyone else.
Tests: a wallet with a card, one without, a refusal, a change of the address while the sheet is open.
Look first at how the card form tells the server of a payment: Apple's goes the same way, so that receipts, refunds and the monthly figures need no change. If that can't be, stop and say what stands in the way, with the two ways round it that you see and what each would cost.
The person who looks after payments reads the change before it goes out. Leave them a few lines on how to try it with a test wallet, and where the keys are kept.
Not now: Google Pay, saved cards, paying from the product's page.`;

/**
 * What every session does at a step, the conversation and the pieces alike: they tell themselves apart by their folder.
 * The conversation proposes three pieces, once. The first piece to look asks; every other, and that one once answered,
 * adds a line at the same place, commits and finishes, keeping both lines at a conflict.
 */
const STEP = callAnswer("codemode", {
	code: `
		const T = "tung__tasks__list__";
		const sh = async (command) => (await tools.bash({ command })).output ?? "";
		if (!(await sh("pwd")).includes(".worktrees")) {
			if ((await tools[T + "read"]({})).tasks.length > 0) return "nothing new";
			return await tools[T + "start"]({ pieces: ["Add Apple Pay", "Show the total", "Say when it arrives"].map((title, at) => ({ title, brief: at === 0 ? ${JSON.stringify(BRIEF)} : "In the cart." })), ask: true });
		}
		if ((await sh("mkdir ../asked 2>/dev/null && echo first")).includes("first"))
			return await tools[T + "need"]({ question: "Show prices in euro or in dollars?", options: ["Euro", "Dollars"] });
		await sh('echo "$(git branch --show-current)" >> cart.txt; git add -A; git commit -qm "Change the cart"; sleep 1');
		for (;;) {
			const answer = await tools[T + "finish"]({ note: "The cart has a new line." });
			if (answer.done) return answer;
			await sh("git fetch -q; git rebase origin/main || { grep -v '^[<=>]' cart.txt > both; mv both cart.txt; git add -A; GIT_EDITOR=true git rebase --continue; }");
		}`,
});
const DOES = [
	STEP,
	// As long as an answer is: more than one line on a phone.
	"Three pieces would do it. Apple Pay comes first, then the total and a note on when it arrives, as those two can wait for it. Shall I?",
	STEP,
	"It is all on main.",
	STEP,
	"Nothing new.",
	STEP,
	"Fine.",
];

it("takes a wish to finished work from the project's home", { skip: BROWSER_SKIP }, async () => {
	const top = await realpath(await mkdtemp(join(tmpdir(), "tasks-page-")));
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
		if (process.env.TASKS_SHOTS === undefined) return;
		await new Promise((resolve) => setTimeout(resolve, 900));
		await browser.screenshot(join(process.env.TASKS_SHOTS, `${name}.png`));
	};
	/** The last words are one line, over the message's own, and their chevron stands over the arrow that sends it. */
	const lined = async (where: string) => {
		type Lined = { words: number; message: number; chevron: number; send: number; high: number; name: string };
		const at = await browser.evaluate<Lined>(`(() => {
			const box = document.querySelector("[data-tung-box]");
			const row = box.querySelector("[data-tung-conversation]");
			const middle = (e) => { const { left, right } = e.getBoundingClientRect(); return (left + right) / 2; };
			const words = (e) => { const range = document.createRange(); range.selectNodeContents(e); return range.getBoundingClientRect().left; };
			const field = box.querySelector("[data-message]");
			return {
				words: words(row.querySelector("span")),
				message: field.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(field).paddingLeft),
				chevron: middle(row.querySelector("svg:last-child")),
				send: middle(box.querySelector("[data-composer-send] svg")),
				high: row.getBoundingClientRect().height,
				name: row.getAttribute("aria-label"),
			};
		})()`);
		if (process.env.TASKS_SHOTS !== undefined) console.log(where, JSON.stringify(at));
		assert.ok(
			Math.abs(at.words - at.message) < 1.1,
			`${where}: the words at ${at.words}, the message at ${at.message}`,
		);
		assert.ok(Math.abs(at.chevron - at.send) < 1.1, `${where}: the chevron at ${at.chevron}, Send at ${at.send}`);
		assert.equal(at.high, 44, where);
		assert.match(at.name, /^Open the conversation\. Three pieces/, where);
	};
	/** Once `selector` stands where it stood for some frames: after the window's size changed, what is in it follows. */
	const still = (selector: string) =>
		browser.evaluate(`(async () => {
			let [last, same] = ["", 0];
			while (same < 6) {
				await new Promise((done) => requestAnimationFrame(done));
				const { top, height } = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect() ?? {};
				same = last === top + " " + height ? same + 1 : 0;
				last = top + " " + height;
			}
		})()`);
	try {
		const { project, own } = await server.host.root(async (ctx) => {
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
			// One the person begins on their own, beside the conversation.
			const slow = [
				callAnswer("bash", { command: "npm test -- --watch=false; sleep 20" }),
				"Dark mode is in. Which blue?",
			];
			const other = await testModelProvider(
				server,
				{ workspace: pi, by: page.as, name: "Slow", script: slow },
				context,
			);
			const { workspace: own } = await makeWorkspace(
				things,
				SessionWorkspace,
				{
					workspace,
					name: "Dark mode",
					input: { model: { provider: other, model: ids.model("faux-1"), thinking: "off" } },
					by: { kind: "person", person: page.as.person },
				},
				ctx,
			);
			return { project: workspace, own };
		}, context);

		// From Coding's sidebar, as a person gets there.
		await page.open(`/?app=${CodingApp}`);
		const row = `[data-coding-row="${project}"]`;
		await browser.wait(there(row));
		await browser.click(`${row} [data-coding-row-name]`);
		await browser.wait(there(`${HOME} [data-message]`));
		await shot("home-empty-desktop");
		await browser.type(`${HOME} [data-message]`, "A cart people like");
		await browser.click(`${HOME} [data-composer-send]`);

		// The one conversation opens, with the pieces in it as cards.
		await browser.wait(there("[data-coding-session]"));
		await browser.wait(says("Three pieces would do it."));
		await browser.wait(`document.querySelectorAll("[data-tung-started] [data-tung-piece]").length === 3`);
		const session = await browser.evaluate<string>(
			`document.querySelector("[data-coding-session]").dataset.codingSession`,
		);
		await browser.wait(there('[data-tung-waiting="3"]'));
		// It is the project's own: the first of its sessions in the sidebar, and the one open.
		await browser.wait(there(`[data-coding-row="${session}"][aria-current="page"]`));
		await browser.wait(
			`document.querySelector('[data-coding-row="${session}"]').getBoundingClientRect().bottom < document.querySelector('[data-coding-row="${own}"]').getBoundingClientRect().top`,
		);
		await shot("conversation-desktop");
		await page.open(`/at/w/${own}?app=${CodingApp}`);
		await browser.wait(there("[data-coding-session] [data-message]"));
		await write(browser, "Try dark mode");
		await browser.click("[data-coding-session] [data-composer-send]");
		await browser.wait(says("npm test"));
		await page.open(`/at/w/${session}?app=${CodingApp}`);
		await browser.wait(there('[data-tung-waiting="3"]'));
		await browser.click("[data-tung-waiting]");
		await browser.wait(pieces("proposed", 3));
		await browser.wait(`document.querySelector("[data-tung-conversation]")?.textContent.includes("Three pieces")`);
		await still("[data-tung-conversation]");
		await lined("a desktop");
		await shot("home-proposed-desktop");
		// On a phone one alone is started from its own sheet, whose button stands in sight under however long a brief.
		await browser.size(PHONE);
		await shot("home-proposed-phone");
		// The conversation is a row to press, in the box's own frame, and the message begins clear under it.
		await still("[data-tung-conversation]");
		const [last, message] = await browser.evaluate<[number, number]>(
			`["[data-tung-box] [data-tung-conversation]", "[data-tung-box] [data-message]"].map((at, n) => { const { top, bottom } = document.querySelector(at).getBoundingClientRect(); return n === 0 ? bottom : top; })`,
		);
		assert.ok(message - last >= 6, `the message begins ${message - last} under the last words`);
		await lined("a phone");
		// What was said about it meanwhile is on it too.
		await server.host.root(async (ctx) => {
			const lists = await (
				await ctx.get(ThingsList, { workspace: project, kind: TasksKind.name, from: "" })
			).list.watch(ctx);
			const list = lists.value.rows[0]?.thing as TasksId;
			await lists.stop();
			const crew = await ctx.get(Crew, { list });
			await crew.tell({ workspace: project, task: 1, text: "Google Pay can wait.", by: null, when: "now" }, ctx);
		}, context);
		await browser.click(`${group("proposed")} [data-tung-piece] button`);
		await browser.wait(
			`document.querySelector("[data-tung-piece-said]")?.textContent.includes("Google Pay can wait.")`,
		);
		await browser.wait(there('[data-tung-piece-next="start"]'));
		await shot("proposal-phone");
		const start = await browser.box('[data-tung-piece-next="start"]');
		const words = await browser.box("[data-tung-piece-sheet] p, [data-tung-piece-sheet] span[class*='brief']");
		assert.ok(start.y + start.height <= PHONE.height, `Start is in sight: ${start.y}`);
		assert.ok(start.y >= words.y + words.height, `nothing lies over the words: ${JSON.stringify([words, start])}`);
		await browser.escape();
		await browser.wait(`!${there("[data-tung-piece-sheet]")}`);
		await browser.size(DESKTOP);
		await still('[data-tung-group-act="proposed"]');
		await browser.click('[data-tung-group-act="proposed"]');
		await browser.wait(there('[data-tung-decisions="1"]'));
		await browser.wait(there(`${group("working")} [data-tung-other="${own}"]`));
		await shot("home-needs-desktop");
		await browser.click("[data-tung-home-settings]");
		await browser.wait(there("[data-tung-work-settings]"));
		// The rules' field is as high as they are long, and the sheet still fits the window.
		await browser.type("[data-tung-work-rules]", `${BRIEF}\n${BRIEF}`);
		await browser.wait(`document.querySelector("[data-tung-work-rules]").getBoundingClientRect().height > 250`);
		const sheet = await browser.box('[role="dialog"]');
		assert.ok(sheet.y >= 0 && sheet.y + sheet.height <= DESKTOP.height, `the settings fit: ${JSON.stringify(sheet)}`);
		const over = await browser.evaluate(`(() => {
			const field = document.querySelector("[data-tung-work-rules]").getBoundingClientRect();
			const save = [...document.querySelectorAll('[role="dialog"] button')].at(-1).getBoundingClientRect();
			return save.top - field.bottom;
		})()`);
		assert.ok(Number(over) > 0, `Save lies ${over} under the field`);
		await shot("settings-desktop");
		await browser.escape();
		await browser.wait(`!${there("[data-tung-work-settings]")}`);
		await browser.size(PHONE);
		await browser.wait(there('[data-tung-option="Euro"]'));
		await still('[data-tung-option="Euro"]');
		assert.equal(
			await browser.evaluate(
				`(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)(document.querySelector("[data-frame] > main"))`,
			),
			0,
			"the page doesn't scroll sideways",
		);
		await shot("home-needs-phone");
		// All that can be done about a piece is behind its one button; the project's settings beside its name.
		await browser.click("[data-tung-group] [data-tung-piece-more]");
		await browser.wait(there("[data-tung-piece-sheet] [data-tung-piece-session]"));
		await shot("piece-sheet-phone");
		await browser.escape();
		await browser.wait(`!${there("[data-tung-piece-sheet]")}`);
		await browser.click('[data-tung-option="Euro"]');
		await browser.wait(pieces("done", 3));
		await browser.wait(`document.querySelector("[data-tung-conversation]")?.textContent.includes("all on main")`);
		await shot("home-done-phone");

		// All are on main, in the project's folder too, and none lost another's line.
		const cart = (await readFile(join(shop, "cart.txt"), "utf8")).trim().split("\n");
		assert.equal(cart.filter((line) => line.startsWith("pi/")).length, 3, cart.join(" | "));
		assert.equal(await git(shop, "rev-parse", "main"), await git(shop, "rev-parse", "origin/main"));
		assert.equal(await git(shop, "status", "--porcelain"), "");

		// What is said on the home goes on in the same conversation.
		await browser.type(`${HOME} [data-message]`, "How is it going?");
		await browser.click(`${HOME} [data-composer-send]`);
		await browser.wait(there(`[data-coding-session="${session}"]`));
		await browser.wait(says("How is it going?"));
		await browser.wait(there("[data-tung-news]"));
		await shot("conversation-phone");
		// A piece's card leads to its session, which opens with its own words only.
		await browser.click("[data-tung-started] [data-tung-piece] a");
		await browser.wait(there("[data-tung-given]"));
		// One quiet line, unfolded by a press.
		await browser.click("[data-tung-given] button");
		await browser.wait(there('[data-tung-given] [aria-expanded="true"]'));
		assert.equal(await browser.evaluate(says("Your turn ends the work")), false);
		await shot("piece-phone");
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(faults(server.errors), []);
	} finally {
		await page.close(context);
		await rm(top, { recursive: true, force: true });
	}
});
