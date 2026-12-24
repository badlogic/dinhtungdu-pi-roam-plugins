// A tour of Pi's main screens for looking at: LOOK_SHOTS=<folder> keeps a screenshot of each, on a desktop and a phone,
// light and dark. LOOK_OFF=1 leaves the look out, for a before. LOOK_GUESTS=<folder>:<folder> adds
// plugins of other people's, to see them in it. Skipped without LOOK_SHOTS and PI_ROAM_BROWSER_TESTS=1.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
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
} from "@earendil-works/pi-roam/v1/testing";

const plugin = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const ANSWER = `The flicker comes from the backdrop, which paints **one frame** before the drawer does.

## What I changed

1. The backdrop and the drawer now start in the same frame.
2. Safari no longer drops the \`will-change\` hint.

\`\`\`ts
const open = () => requestAnimationFrame(() => setShown(true));
\`\`\`

| Browser | Before | After |
| --- | --- | --- |
| Safari | 48 ms | 0 ms |
| Chrome | 16 ms | 0 ms |

> Worth checking on an older iPhone too.

Want me to [open a pull request](https://example.com)?`;

it(
	"shows every main screen",
	{ skip: process.env.LOOK_SHOTS === undefined || BROWSER_SKIP, timeout: 300_000 },
	async () => {
		const plugins = [plugin("../../tabs/"), plugin("../../tutor/"), TEST_MODEL_PROVIDER];
		if (process.env.LOOK_OFF === undefined) plugins.unshift(plugin("../"));
		// Plugins of other people's, to see them in the look: folders, `:` between.
		plugins.push(...(process.env.LOOK_GUESTS ?? "").split(":").filter((path) => path !== ""));
		const page = await openPage({ plugins, as: owner, viewport: DESKTOP, colorScheme: "light" }, context);
		const { browser, server } = page;
		const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
		const shot = async (name: string) => {
			await wait(450);
			if (process.env.LOOK_SHOTS !== undefined)
				await browser.screenshot(join(process.env.LOOK_SHOTS, `${name}.png`));
		};
		try {
			await page.open(`/?app=${CodingApp}`);
			await browser.wait(`document.querySelector("[data-coding-rail]") !== null`);
			const root = await browser.evaluate<WorkspaceId>(
				`document.querySelector("[data-coding-rail]").dataset.codingRail`,
			);
			const script = [
				callAnswer("bash", { command: "npm test -- cart" }),
				ANSWER,
				"Opened. It is ready for your review.",
			];
			const provider = await testModelProvider(server, { workspace: root, by: page.as, script }, context);
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const made = await server.host.root(async (ctx) => {
				const things = await ctx.get(Things, {});
				const by = { kind: "person", person: page.as.person } as const;
				const project = async (name: string) =>
					(
						await makeWorkspace(
							things,
							Project,
							{ workspace: root, name, input: { folder: "/tmp", model }, by },
							ctx,
						)
					).workspace;
				const [hydrogen, storefront] = [await project("hydrogen"), await project("storefront-kit")];
				const session = async (workspace: WorkspaceId, name: string) =>
					(await makeWorkspace(things, SessionWorkspace, { workspace, name, input: {}, by }, ctx)).workspace;
				await session(storefront, "Upgrade checkout");
				await session(root, "Compare standing desks");
				const chat = await session(hydrogen, "Cart drawer flicker");
				await makeThing(things, BoardKind, { workspace: hydrogen, name: "Nav sketches", input: {}, by }, ctx);
				const { thing: notes } = await makeThing(
					things,
					DocumentKind,
					{ workspace: hydrogen, name: "Launch notes", input: { markdown: `# Launch notes\n\n${ANSWER}` }, by },
					ctx,
				);
				return { hydrogen, chat, notes };
			}, context);
			const chat = `/at/w/${made.chat}?app=${CodingApp}`;
			await page.open(chat);
			await browser.wait(
				`document.querySelector("[data-composer-field] [contenteditable], [data-composer-field] textarea") !== null`,
			);
			const field = "[data-composer-field] [contenteditable], [data-composer-field] textarea";
			const say = async (text: string) => {
				await browser.type(field, text);
				await wait(300);
				await browser.enter();
				await wait(3500);
			};
			await browser.click(field);
			await say("The cart drawer flickers when it opens on Safari. Can you find out why?");
			await say("Yes please");

			const press = (selector: string) =>
				browser.evaluate(`document.querySelector(${JSON.stringify(selector)})?.click()`);
			for (const scheme of ["light", "dark"] as const) {
				await browser.colorScheme(scheme);
				for (const [form, viewport] of [
					["desktop", DESKTOP],
					["phone", PHONE],
				] as const) {
					if (!`${form}-${scheme}`.startsWith(process.env.LOOK_ONLY ?? "")) continue;
					await browser.size(viewport);
					const at = (name: string) => shot(`${form}-${scheme}-${name}`);
					await page.open(chat);
					await browser.wait(`document.body.textContent.includes("ready for your review")`);
					await wait(500);
					await at("chat");
					await browser.click(field);
					await browser.type(field, "Ship it");
					await at("typed");
					if (process.env.LOOK_PROBE !== undefined) console.log(await browser.evaluate(process.env.LOOK_PROBE));
					await browser.evaluate(
						`document.querySelectorAll("[data-transcript] *").forEach((e) => { if (e.scrollHeight > e.clientHeight + 40 && getComputedStyle(e).overflowY !== "visible") e.scrollTop = 0; })`,
					);
					await at("chat-top");
					await page.open(`/?app=${CodingApp}`);
					await browser.wait(`document.querySelector("[data-composer]") !== null`);
					await at("start");
					if (form === "phone") {
						await browser.click("[data-coding-rail-open]");
						await browser.settled("[data-coding-drawer]");
						await at("drawer");
						await browser.evaluate(`document.querySelector("[data-coding-drawer] [data-coding-more]")?.click()`);
						await at("row-menu");
					} else {
						await browser.evaluate(`document.querySelector("[data-coding-sidebar] [data-coding-more]")?.click()`);
						await at("row-menu");
					}
					await page.open(`/-/~inbox?app=${CodingApp}`);
					await at("inbox");
					await page.open(`/at/w/${made.hydrogen}/t/${made.notes}?app=${CodingApp}`);
					await browser.wait(`document.body.textContent.includes("Worth checking")`);
					await at("document");
					await page.open(`/at/w/${root}/-/~settings?app=${CodingApp}`);
					await browser.wait(
						`document.querySelector("[data-things-settings], [data-coding-hosted-settings]") !== null`,
					);
					await at("settings");
					await page.open("/?app=tung.tabs.library");
					await browser.wait(`document.querySelectorAll("[data-tung-library-row]").length > 3`);
					await at("library");
					if (form === "desktop") await press("[data-tung-customize]");
					await at("customize");
					await page.open("/?app=tung.tutor.app");
					await at("tutor");
					await page.open("/?app=pi.chrome.plugins");
					await wait(600);
					await at("plugins");
					await page.open("/?modal=pi.chrome.me/preferences");
					await wait(900);
					await at("preferences");
					await page.open("/");
					await wait(2500);
					await at("home");
					await page.open(`/?app=${CodingApp}`);
					await browser.wait(`document.querySelector("[data-command-menu-button]") !== null`);
					await press("[data-command-menu-button]");
					await at("search");
				}
			}
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	},
);
