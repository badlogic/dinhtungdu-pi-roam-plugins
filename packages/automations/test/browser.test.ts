// The automations as a person meets them: found among Pi's apps, one made in the form, run now, its session opened with
// the prompt in it, paused, changed and deleted. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// AUTOMATIONS_SHOTS=<folder> keeps screenshots, AUTOMATIONS_BESIDE=studio runs it with other plugins on.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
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
import { AutomationKind, AutomationsApp } from "../contract.ts";
import { Store } from "../store.ts";
import { MINUTE, type When } from "../when.ts";
import { faults } from "./faults.ts";

process.env.AUTOMATIONS_LOOK_MS = "500";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.AUTOMATIONS_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
/** Its tile on Pi's own Home, or its place in Studio's bar. */
const APP = `:is([data-app-tile="tile"], [data-app-tile="tung.automations.home-tile"], [data-studio-app="${AutomationsApp}"])`;
/** Nothing comes or goes any more: a sheet on its way moves what is in it from under the pointer. */
const STILL = "document.getAnimations().every((one) => one.effect?.getTiming().iterations === Infinity)";
const DEMO = "Look through yesterday's errors and tell me what is new.";

const walk = (name: string, viewport: Viewport, colorScheme: "light" | "dark") =>
	it(`makes one in the form and runs it now, on a ${name}`, { skip: BROWSER_SKIP }, async () => {
		const page = await openPage(
			{
				plugins: [at("../"), ...BESIDE, TEST_MODEL_PROVIDER],
				leaveOut: ["onboarding"],
				as: owner,
				viewport,
				colorScheme,
			},
			context,
		);
		const { browser, server } = page;
		const shot = async (what: string) => {
			if (process.env.AUTOMATIONS_SHOTS === undefined) return;
			await new Promise((resolve) => setTimeout(resolve, 700));
			await browser.screenshot(join(process.env.AUTOMATIONS_SHOTS, `${what}-${name}.png`));
		};
		const press = async (selector: string) => {
			await browser.wait(there(selector));
			await browser.wait(STILL);
			await browser.click(selector);
		};
		/** All that can be done about one: behind its "…". */
		const options = async (row: string) => {
			await press(`${row} [data-automation-more]`);
			await browser.wait(there("[data-automation-sheet]"));
		};
		try {
			const { project, chosen } = await server.host.root(async (ctx) => {
				const things = await ctx.get(Things, {});
				const pi = await things.pi({}, ctx);
				const by = { kind: "person", person: page.as.person } as const;
				const script = [callAnswer("bash", { command: "sleep 2" }), "Two new errors, both in the cart."];
				const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
				const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
				const { workspace: project } = await makeWorkspace(
					things,
					Project,
					{ workspace: pi, name: "Shop", input: { folder: "/tmp", model }, by },
					ctx,
				);
				const { workspace: chosen } = await makeWorkspace(
					things,
					SessionWorkspace,
					{ workspace: project, name: "Dark mode", input: {}, by },
					ctx,
				);
				return { project, chosen };
			}, context);

			await page.open("/");
			await browser.wait(there(APP));
			await shot("home");
			await browser.click(APP);
			await browser.wait(there("[data-automations]"));
			await browser.wait(says("What Pi does by itself stands here"));
			await shot("empty");
			await browser.click("[data-automation-new]");
			await browser.wait(there('[data-automation-form="new"]'));
			assert.equal(
				await browser.evaluate(`document.querySelector("[data-automation-make]").disabled`),
				true,
				"nothing to make yet",
			);
			await browser.type("[data-automation-prompt]", DEMO);
			// The sheet slides in.
			await browser.wait(STILL);
			await browser.click('[data-automation-kind="weekly"]');
			await browser.click('[data-automation-day="5"]');
			await browser.wait(`document.querySelectorAll('[data-automation-day][aria-pressed="true"]').length === 4`);
			await browser.wait(`document.querySelector("[data-automation-first]").dataset.automationFirst === "09:00"`);
			await shot("form");
			const save = await browser.box("[data-automation-make]");
			assert.ok(save.x >= 0 && save.x + save.width <= viewport.width, "the form is as wide as the page");
			await browser.wait(STILL);
			await browser.click("[data-automation-make]");
			await browser.wait(there('[data-automation-stands="waiting"]'));
			await browser.wait(`!${there("[data-automation-form]")}`);
			await browser.wait(says("Mon, Tue, Wed, Thu at 09:00"));

			await options("[data-automation]");
			await browser.wait(says("Mon, Tue, Wed, Thu at 09:00 · new session in Shop"));
			await press('[data-automation-main="runNow"]');
			await browser.wait(`!${there("[data-automation-sheet]")}`);
			await browser.wait(there('[data-automation-stands="running"] a[data-automation-session]'));
			await shot("running");
			await browser.wait(there('[data-automation-last="done"] [data-automation-session]'));
			// Its times are as they were: Run now is besides them.
			await browser.wait(there('[data-automation-stands="waiting"]'));

			// The others there can be: one every so often in a session, one that runs late, one that failed.
			await server.host.root(async (ctx) => {
				const things = await ctx.get(Things, {});
				const store = await ctx.get(Store, {});
				const by = { kind: "person", person: page.as.person } as const;
				const more = async (name: string, workspace: typeof project, when: When) => {
					const input = { prompt: "Look.", when, zone: "Asia/Tokyo" };
					const { thing } = await makeThing(things, AutomationKind, { workspace, name, input, by }, ctx);
					const row = (await store.rows.one.page({ thing }, 1, ctx)).items[0];
					assert.ok(row !== undefined);
					return row;
				};
				const late = await more("Is the shop still up?", chosen, { kind: "every", minutes: 90 });
				await store.put({ ...late, now: { ...late.now, due: Date.now() - 300 * MINUTE } }, ctx);
				const failed = await more("Weekly report for everyone who works on the shop", project, {
					kind: "daily",
					time: "18:30",
				});
				const last = { at: Date.now() - 60 * MINUTE, late: false, session: null, how: "failed", why: "" } as const;
				const why = "New sessions there have no model. Set one in the project's settings.";
				await store.put({ ...failed, now: { ...failed.now, on: false, due: null, last: { ...last, why } } }, ctx);
			}, context);
			await browser.wait(`document.querySelectorAll("[data-automation]").length === 3`);
			await browser.wait(`document.querySelectorAll('[data-automation-last="done"]').length === 2`);
			await browser.wait(there('[data-automation-stands="paused"][data-automation-last="failed"]'));
			// Its times are Tokyo's; when it runs next is told on the reader's own clock.
			const said = await browser.evaluate<string>(
				`[...document.querySelectorAll("[data-automation-next]")].find((one) => one.closest("[data-automation]").textContent.includes("still up")).textContent`,
			);
			const [, hours, minutes] = /(\d\d):(\d\d)/.exec(said) ?? [];
			const due = new Date(Date.now() + 90 * MINUTE);
			const off = Math.abs(Number(hours) * 60 + Number(minutes) - due.getHours() * 60 - due.getMinutes());
			assert.ok(Math.min(off, 1_440 - off) <= 3, `${said}: in the reader's time`);
			await shot("list");

			// Its session, with the prompt as it was written and nothing of what only the agent is told.
			const session = await browser.evaluate<string>(
				`[...document.querySelectorAll("[data-automation]")].find((one) => one.textContent.includes("Mon, Tue")).querySelector("[data-automation-session]").dataset.automationSession`,
			);
			assert.notEqual(session, chosen);
			await browser.click(`[data-automation-session="${session}"]`);
			await browser.wait(there("[data-automation-said]"));
			await browser.wait(says("Two new errors"));
			assert.equal(await browser.evaluate(says("Nobody may be reading along")), false);
			await shot("session");
			await browser.back();
			await browser.wait(`document.querySelectorAll("[data-automation]").length === 3`);

			// Changed: its fields hold what it has, and another time counts at once.
			const own = await browser.evaluate<string>(
				`document.querySelector('[data-automation-session="${session}"]').closest("[data-automation]").dataset.automation`,
			);
			const card = `[data-automation="${own}"]`;
			await options(card);
			await press("[data-automation-change]");
			await browser.wait(there('[data-automation-form="change"]'));
			// Back closes what is open, and stays in the app.
			await browser.wait(STILL);
			await browser.back();
			await browser.wait(`!${there("[role=dialog]")}`);
			assert.ok(await browser.evaluate(there("[data-automations]")), "Back closes the form, not the app");
			await options(card);
			await press("[data-automation-change]");
			await browser.wait(there('[data-automation-form="change"]'));
			assert.equal(await browser.evaluate(`document.querySelector("[data-automation-prompt]").value`), DEMO);
			await browser.wait(STILL);
			await browser.click('[data-automation-kind="every"]');
			await browser.wait(there("[data-automation-every]"));
			// Each of its runs has a session of its own to say what came of it: there is nothing to be quiet about.
			assert.equal(await browser.evaluate(there("[data-automation-quiet]")), false);
			await shot("change");
			await press("[data-automation-save]");
			await browser.wait(`!${there("[role=dialog]")}`);
			await browser.wait(`document.querySelector('${card}').textContent.includes("Every hour")`);

			await options(card);
			await press('[data-automation-turn="off"]');
			await browser.wait(there(`${card}[data-automation-stands="paused"]`));
			await browser.wait(`!${there("[role=dialog]")}`);
			await options(card);
			await browser.wait(there('[data-automation-main="resume"]'));
			await press("[data-automation-remove]");
			await browser.wait(there("[data-automation-confirm]"));
			await shot("delete");
			await press("[data-automation-confirm] [data-things-confirm-go]");
			await browser.wait(`!${there(card)}`);
			await browser.wait(`!${there("[role=dialog]")}`);
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(faults(server.errors), []);
		} finally {
			await page.close(context);
		}
	});

const inSession = () =>
	it("makes one in a session with Pi's own + New", { skip: BROWSER_SKIP }, async () => {
		const page = await openPage(
			{
				plugins: [at("../"), ...BESIDE, TEST_MODEL_PROVIDER],
				leaveOut: ["onboarding"],
				as: owner,
				viewport: DESKTOP,
				colorScheme: "light",
			},
			context,
		);
		const { browser, server } = page;
		const shot = async (what: string) => {
			if (process.env.AUTOMATIONS_SHOTS === undefined) return;
			await new Promise((resolve) => setTimeout(resolve, 700));
			await browser.screenshot(join(process.env.AUTOMATIONS_SHOTS, `${what}.png`));
		};
		try {
			const session = await server.host.root(async (ctx) => {
				const things = await ctx.get(Things, {});
				const pi = await things.pi({}, ctx);
				const by = { kind: "person", person: page.as.person } as const;
				const provider = await testModelProvider(
					server,
					{ workspace: pi, by: page.as, script: ["Fine."] },
					context,
				);
				const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
				const input = { folder: "/tmp", model };
				const { workspace } = await makeWorkspace(things, Project, { workspace: pi, name: "Shop", input, by }, ctx);
				const made = { workspace, name: "Dark mode", input: {}, by };
				return (await makeWorkspace(things, SessionWorkspace, made, ctx)).workspace;
			}, context);
			await page.open(`/at/w/${session}?app=${CodingApp}`);
			await browser.wait(there("[data-coding-add]"));
			await browser.click("[data-coding-add]");
			await browser.wait(there("[data-coding-add-new]"));
			await browser.click("[data-coding-add-new]");
			const offer = `[data-things-make="${AutomationKind.name}"]`;
			await browser.wait(there(offer));
			await browser.wait(STILL);
			await browser.click(offer);
			await browser.wait(there("[data-automation-prompt]"));
			await browser.type("[data-automation-prompt]", DEMO);
			await browser.wait(STILL);
			await browser.wait(`!document.querySelector("[data-things-make-go]").disabled`);
			await browser.wait(`document.querySelector("[data-automation-quiet]").ariaChecked === "false"`);
			await browser.click("[data-automation-quiet]");
			await browser.wait(`document.querySelector("[data-automation-quiet]").ariaChecked === "true"`);
			await shot("plus-new");
			await browser.click("[data-things-make-go]");
			// It opens beside the conversation, with all there is to do about it.
			await browser.wait(there("[data-automation-page]"));
			await browser.wait(says("Every day at 09:00 · in Dark mode · only says what is new"));
			await shot("in-session");
			await browser.wait(STILL);
			await browser.click('[data-automation-main="runNow"]');
			await browser.wait(says(": done"));
			await browser.size(PHONE);
			await shot("in-session-phone");
			await browser.wait(STILL);
			assert.ok(
				await browser.evaluate(
					`(() => { const { left, right } = document.querySelector("[data-automation-page]").getBoundingClientRect(); return left === 16 && right === innerWidth - 16; })()`,
				),
				"with room at both sides on a phone",
			);
			const [button, list] = [
				await browser.box("[data-automation-main]"),
				await browser.box("[data-automation-about] > ul"),
			];
			assert.deepEqual([list.x, list.width], [button.x, button.width], "the rows end where the button does");
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(faults(server.errors), []);
		} finally {
			await page.close(context);
		}
	});

describe("a person", { concurrency: true }, () => {
	inSession();
	walk("desktop", DESKTOP, "dark");
	walk("phone", PHONE, "light");
});
