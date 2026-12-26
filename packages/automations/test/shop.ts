// A Pi to look at the automations in: a project, two sessions, and automations of every state, with texts as long as
// real ones. Only for tests.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { AutomationKind, AutomationsApp } from "../contract.ts";
import { type Row, Store } from "../store.ts";
import { MINUTE, type When } from "../when.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export const STUDIO = at("../../studio/");
export const BESIDE = (process.env.AUTOMATIONS_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));
export const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
/** Nothing comes or goes any more: a sheet on its way moves what is in it from under the pointer. */
export const STILL = "document.getAnimations().every((one) => one.effect?.getTiming().iterations === Infinity)";

export const LONG_PROMPT = Array.from(
	{ length: 8 },
	(_, at) =>
		`${at + 1}. Read what customers wrote since the last run, sort it by what it is about, and say for each how many wrote it and what they would like to happen, in their own words where these are short.`,
).join("\n");

/** As on an iPhone, whose browser keeps no row of a list in place by itself. */
export const asIphone = (browser: { call(method: string, params: object): Promise<unknown> }) =>
	browser.call("Page.addScriptToEvaluateOnNewDocument", {
		source: `const real = CSS.supports.bind(CSS);
			CSS.supports = (...asked) => asked[0] !== "overflow-anchor" && real(...asked);
			document.addEventListener("DOMContentLoaded", () => {
				const style = document.createElement("style");
				style.textContent = "* { overflow-anchor: none !important }";
				document.head.append(style);
			});`,
	});

/** `bare`: nobody made a project or a session yet. */
export async function openShop({
	viewport,
	colorScheme,
	bare = false,
	beside = BESIDE,
	script = ["Fine."],
}: {
	readonly bare?: boolean;
	/** The folders of the plugins that are on beside this one. */
	readonly beside?: readonly string[];
	/** What the agent of each session says, one after the other. */
	readonly script?: readonly string[];
	readonly viewport: Viewport;
	readonly colorScheme: "light" | "dark";
}) {
	const plugins = [at("../"), ...beside, TEST_MODEL_PROVIDER];
	const page = await openPage({ plugins, leaveOut: ["onboarding"], as: owner, viewport, colorScheme }, context);
	const { browser, server } = page;
	const by = { kind: "person", person: page.as.person } as const;
	const app = `/?app=${AutomationsApp}`;
	const shot = async (name: string) => {
		if (process.env.AUTOMATIONS_SHOTS === undefined) return;
		await new Promise((resolve) => setTimeout(resolve, 500));
		await browser.screenshot(join(process.env.AUTOMATIONS_SHOTS, `${name}.png`));
	};
	if (bare) return { page, shot, app, seed: () => Promise.reject(new Error("there is no shop")) };
	const { project, session, other } = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const provider = await testModelProvider(server, { workspace: pi, by: page.as, script: [...script] }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const input = { folder: "/tmp", model };
		const { workspace: project } = await makeWorkspace(
			things,
			Project,
			{ workspace: pi, name: "Shop", input, by },
			ctx,
		);
		const inProject = async (name: string) =>
			(await makeWorkspace(things, SessionWorkspace, { workspace: project, name, input: {}, by }, ctx)).workspace;
		return {
			project,
			session: await inProject("Dark mode"),
			other: await inProject("What people write about the new cart and its prices"),
		};
	}, context);

	/** One of every state. */
	const seed = () =>
		server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const store = await ctx.get(Store, {});
			const now = Date.now();
			const put = async (name: string, workspace: typeof project, when: When, change: Partial<Row["now"]>) => {
				const input = { prompt: LONG_PROMPT, when, zone: Intl.DateTimeFormat().resolvedOptions().timeZone };
				const { thing } = await makeThing(things, AutomationKind, { workspace, name, input, by }, ctx);
				const row = (await store.rows.one.page({ thing }, 1, ctx)).items[0];
				if (row === undefined) throw new Error("not stored");
				await store.put({ ...row, now: { ...row.now, ...change } }, ctx);
				return thing;
			};
			const done = { at: now - 150 * MINUTE, late: false, session, how: "done", why: "" } as const;
			const daily = { kind: "daily", time: "09:00" } as const;
			const weekdays: When = { kind: "weekly", days: [1, 2, 3, 4, 5], time: "07:30" };
			const noModel = "New sessions there have no model. Set one in the project's settings.";
			return {
				long: await put(
					"What customers wrote about the cart, the prices and the new way to pay since yesterday",
					project,
					{ kind: "weekly", days: [1, 2, 4, 6, 7], time: "09:00" },
					{ last: done },
				),
				fresh: await put("Errors of the night", project, weekdays, {}),
				late: await put(
					"Is the shop still up?",
					session,
					{ kind: "every", minutes: 90 },
					{
						last: { ...done, late: true, at: now - 40 * MINUTE },
					},
				),
				failed: await put("Weekly report", project, daily, {
					last: { ...done, session: null, how: "failed", why: noModel },
				}),
				limited: await put(
					"Watch the queue",
					other,
					{ kind: "every", minutes: 60 },
					{
						last: done,
						limit: 3,
						count: 3,
						day: new Date().toLocaleDateString("en-CA"),
					},
				),
				paused: await put("Backups", project, daily, { on: false, due: null, last: done }),
				over: await put(
					"Remind me of the invoice",
					session,
					{ kind: "once", date: "2099-03-03", time: "10:00" },
					{
						due: null,
						last: { ...done, at: now - 3 * 1_440 * MINUTE },
					},
				),
			};
		}, context);

	return { page, shot, app, seed, project, session, other };
}
