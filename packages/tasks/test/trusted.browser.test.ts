// The trusted conversation as a person meets it: its switch in the project's settings, on with nothing pressed, and the
// line it leaves when it put sessions away, with its Undo. On a desktop and on a phone. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TASKS_SHOTS=<folder> and TASKS_BESIDE=studio as in browser.test.ts.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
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
import { faults } from "./faults.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.TASKS_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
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

describe("a trusted conversation, on the page", { concurrency: 2 }, () => {
	for (const [where, viewport] of [
		["a desktop", DESKTOP],
		["a phone", PHONE],
	] as const satisfies readonly (readonly [string, Viewport])[])
		it(
			`has its switch, and a line that can be undone, on ${where}`,
			{ skip: BROWSER_SKIP, timeout: 60_000 },
			async () => {
				const page = await openPage(
					{
						plugins: [at("../"), at("../../worktrees/"), ...BESIDE, TEST_MODEL_PROVIDER],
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
						const script = [TIDIES, "Your two old sessions are in the Archive."];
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

					// Asked, it does it, and the conversation says what was done, each with its way back.
					await browser.type(`${HOME} [data-message]`, "Tidy up here");
					await browser.click(`${HOME} [data-composer-send]`);
					await browser.wait(there('[data-tung-did="archived"] [data-tung-undo]'));
					await browser.wait(`document.body.textContent.includes("in the Archive.")`);
					assert.equal(
						await browser.evaluate(
							`document.querySelector('[data-tung-did="archived"]').textContent.includes("Archived 2 sessions")`,
						),
						true,
					);
					assert.equal(
						await browser.evaluate(
							`document.querySelector('[data-tung-did="renamed"]').textContent.includes("Try dark mode")`,
						),
						true,
					);
					await shot("did");
					const archived = () =>
						server.host.root(
							async (ctx) =>
								(await (await ctx.get(Things, {})).archivedOf({ workspaces: sessions }, ctx)).filter(
									(one) => one.archived,
								).length,
							context,
						);
					assert.equal(await archived(), 2);
					// What is left is the project and its conversation, called as the project is: it never puts itself away.
					await browser.wait(
						`[...document.querySelectorAll("[data-coding-row]")].map((row) => row.textContent).join() === "Shop,Shop"`,
					);
					await browser.click('[data-tung-did="archived"] [data-tung-undo]');
					// Both come back. The store is asked a little after the page knows.
					for (let tries = 0; tries < 50 && (await archived()) > 0; tries++)
						await new Promise((resolve) => setTimeout(resolve, 50));
					assert.equal(await archived(), 0);
					await browser.wait(`!${there('[data-tung-did="archived"] [data-tung-undo]')}`);
					await browser.wait(there('[data-tung-did="renamed"] [data-tung-undo]'));
					await browser.click('[data-tung-did="renamed"] [data-tung-undo]');
					await browser.wait(`!${there('[data-tung-did="renamed"] [data-tung-undo]')}`);
					await shot("undone");
					assert.equal(
						await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"),
						true,
						"nothing runs off the screen",
					);
					assert.deepEqual(browser.errors, []);
					assert.deepEqual(faults(server.errors), []);
				} finally {
					await page.close(context);
				}
			},
		);
});
