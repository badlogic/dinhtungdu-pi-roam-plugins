// The trusted conversation as a person meets it: its switch in the project's settings, on with nothing pressed, and a chat
// that shows nothing of what it did with sessions, those lines from before among it. On a desktop and on a phone. Skipped
// without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TASKS_SHOTS=<folder> and TASKS_BESIDE=studio as in browser.test.ts.
import assert from "node:assert/strict";
import { cp, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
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
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import type { Did } from "../contract.ts";
import { Lines } from "./old-lines/lines.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.TASKS_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));
const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const HOME = "[data-tung-home]";

/** The conversation names one session better, then puts all but itself away. */
const TIDIES = callAnswer("codemode", {
	code: `
		const T = "tung__tasks__list__";
		const all = (await tools[T + "sessions"]({})).filter(({ name }) => name !== "Shop");
		const untitled = all.find(({ name }) => name === "Untitled");
		await tools[T + "rename"]({ session: untitled.session, name: "Try dark mode" });
		return await tools[T + "archive"]({ sessions: all.map(({ session }) => session) });`,
});

/** Asked for them, it takes them out of the Archive again. */
const BACK = callAnswer("codemode", {
	code: `
		const T = "tung__tasks__list__";
		const away = await tools[T + "sessions"]({ archived: true });
		return await tools[T + "restore"]({ sessions: away.map(({ session }) => session) });`,
});

/** Whatever of tidying the page says, and how high the rows of the lines from before are. */
const TIDYING = `({
	words: /Archived|Renamed|Undo|Try dark mode|Took /.test(document.querySelector("[data-row-key]").parentElement.innerText),
	rows: [...document.querySelectorAll('[data-row-key]:has([data-transcript-entry="tung.tasks.did"])')].map((row) => row.getBoundingClientRect().height),
})`;

/** A plugin that writes a line as Tasks once did, in a folder of its own: plugins never lie inside one another. */
let oldLines: string;
before(async () => {
	oldLines = await realpath(await mkdtemp(join(tmpdir(), "old-lines-")));
	await cp(at("old-lines/"), oldLines, { recursive: true });
	const requires = ["pi.harness", "pi.sessions"];
	const about = { name: "test.old-lines", version: "0.1.0", title: "Old lines", description: "For a test.", requires };
	await writeFile(join(oldLines, "plugin.json"), JSON.stringify(about));
});
after(() => rm(oldLines, { recursive: true, force: true }));

describe("a trusted conversation, on the page", { concurrency: 2 }, () => {
	for (const [where, viewport] of [
		["a desktop", DESKTOP],
		["a phone", PHONE],
	] as const satisfies readonly (readonly [string, Viewport])[])
		it(
			`has its switch, and tidies without a line in the chat, on ${where}`,
			{ skip: BROWSER_SKIP, timeout: 60_000 },
			async () => {
				const page = await openPage(
					{
						plugins: [at("../"), at("../../worktrees/"), oldLines, ...BESIDE, TEST_MODEL_PROVIDER],
						as: owner,
						viewport,
						colorScheme: viewport === PHONE ? "light" : "dark",
					},
					context,
				);
				const { browser, server } = page;
				const shot = async (name: string) => {
					if (process.env.TASKS_SHOTS === undefined) return;
					await new Promise((resolve) => setTimeout(resolve, 900));
					await browser.screenshot(join(process.env.TASKS_SHOTS, `${name}-${where.slice(2)}.png`));
				};
				try {
					const { project, sessions } = await server.host.root(async (ctx) => {
						const things = await ctx.get(Things, {});
						const pi = await things.pi({}, ctx);
						const script = [TIDIES, "Your two old sessions are put away.", BACK, "Both are back."];
						const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
						const by = { kind: "person", person: page.as.person } as const;
						const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
						const { workspace: project } = await makeWorkspace(
							things,
							Project,
							{ workspace: pi, name: "Shop", input: { folder: "/tmp", model }, by },
							ctx,
						);
						const sessions: WorkspaceId[] = [];
						for (const name of ["Untitled", "Compare payment providers"])
							sessions.push(
								(
									await makeWorkspace(
										things,
										SessionWorkspace,
										{ workspace: project, name, input: {}, by },
										ctx,
									)
								).workspace,
							);
						return { project, sessions };
					}, context);
					await page.open(`/at/w/${project}?app=${CodingApp}`);
					await browser.wait(there(`${HOME} [data-message]`));

					// On, with nothing pressed; off and on again at a press, and it says which.
					await browser.click("[data-tung-home-settings]");
					await browser.wait(there('[data-tung-trusted="works"]'));
					assert.equal(await browser.evaluate(there("[data-tung-archives]")), true);
					await shot("trust-settings");
					await browser.click("[data-tung-trusted] [role=switch], [data-tung-trusted][role=switch]");
					await browser.wait(there('[data-tung-trusted="off"]'));
					await browser.click("[data-tung-trusted] [role=switch], [data-tung-trusted][role=switch]");
					await browser.wait(there('[data-tung-trusted="works"]'));
					await browser.escape();
					await browser.wait(`!${there("[data-tung-work-settings]")}`);

					// Asked, it does it, and its answer is all the chat says of it.
					await browser.type(`${HOME} [data-message]`, "Tidy up here");
					await browser.click(`${HOME} [data-composer-send]`);
					await browser.wait(`document.body.textContent.includes("are put away.")`);
					const archived = () =>
						server.host.root(
							async (ctx) =>
								(await (await ctx.get(Things, {})).archivedOf({ workspaces: sessions }, ctx)).filter(
									(one) => one.archived,
								).length,
							context,
						);
					assert.equal(await archived(), 2);
					// A line from before it was so, and what was said after it.
					const conversation = (await browser.evaluate(`location.pathname.split("/").at(-1)`)) as WorkspaceId;
					const did: Did = {
						did: "archived",
						finished: true,
						sessions: [{ session: sessions[0] as string, parent: project, name: "Dark mode", was: "" }],
					};
					await server.host.root(
						async (ctx) =>
							(await ctx.get(Lines, { session: sessionOf(conversation) })).write({ id: "old", data: did }, ctx),
						context,
					);
					await browser.wait(there('[data-transcript-entry="tung.tasks.did"]'));
					await shot("tidied");
					assert.deepEqual(await browser.evaluate(TIDYING), { words: false, rows: [0] });
					// What is left is the project and its conversation, called as the project is: it never puts itself away.
					await browser.wait(
						`[...document.querySelectorAll("[data-coding-row]")].map((row) => row.textContent).join() === "Shop,Shop"`,
					);

					// The way back is a word.
					await browser.type("[data-message]", "Bring them back");
					await browser.click("[data-composer-send]");
					await browser.wait(`document.body.textContent.includes("Both are back.")`);
					assert.equal(await archived(), 0);
					await shot("back");
					assert.deepEqual(await browser.evaluate(TIDYING), { words: false, rows: [0] });
					assert.equal(
						await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"),
						true,
						"nothing runs off the screen",
					);
					assert.deepEqual(browser.errors, []);
					assert.deepEqual(server.errors, []);
				} finally {
					await page.close(context);
				}
			},
		);
});
