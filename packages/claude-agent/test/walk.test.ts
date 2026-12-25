// Claude through the Agent SDK as a person meets it, on a phone and a desktop: no model yet, so they add one where Pi
// offers it; Claude Code isn't signed in, so they see the command; signed in, they make it, pick a model and talk, and
// stop an answer. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; CLAUDE_AGENT_SHOTS=<folder> keeps
// screenshots, CLAUDE_AGENT_BESIDE=studio runs it with other plugins on.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, ThingsList, until } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { ClaudeProvider } from "../contract.ts";
import { text, told } from "./anthropic.ts";
import { place, talked } from "./place.ts";
import { running } from "./rig.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.CLAUDE_AGENT_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));

for (const [size, viewport] of [
	["phone", PHONE],
	["desktop", DESKTOP],
] as const)
	it(`is added and used on a ${size}`, { skip: BROWSER_SKIP, timeout: 45_000 }, async (t) => {
		const claude = await place((body) => {
			const last = told(body).at(-1) ?? "";
			return last.endsWith("Count to three")
				? { blocks: [text("One two "), { type: "wait", ms: 20_000 }, text("three")] }
				: { blocks: [text("Hello from Claude.")] };
		}, false);
		const page = await openPage(
			{ plugins: [at("../"), ...BESIDE], as: owner, viewport, colorScheme: size === "phone" ? "light" : "dark" },
			context,
		);
		const { browser, server } = page;
		let closed: Promise<void> | undefined;
		const close = () => {
			closed ??= page.close(context).finally(() => claude.close());
			return closed;
		};
		t.signal.addEventListener("abort", () => void close(), { once: true });
		const shot = async (name: string) => {
			if (process.env.CLAUDE_AGENT_SHOTS === undefined) return;
			await new Promise((resolve) => setTimeout(resolve, 900));
			await browser.screenshot(join(process.env.CLAUDE_AGENT_SHOTS, `${size}-${name}.png`));
		};
		try {
			await page.open(`/?app=${CodingApp}`);
			const label = (words: string) =>
				`[...document.querySelectorAll("button, a, [role=button], [role=option], [role=menuitem]")].filter((e) => e.getBoundingClientRect().width > 0 && (e.getAttribute("aria-label") ?? e.textContent).includes(${JSON.stringify(words)})).at(-1)`;
			const press = async (words: string) => {
				await browser.wait(`${label(words)} !== undefined`);
				await browser.evaluate(`${label(words)}.setAttribute("data-pressed-by-test", ${JSON.stringify(words)})`);
				await browser.click(`[data-pressed-by-test=${JSON.stringify(words)}]`);
			};
			const says = (words: string) => browser.wait(`document.body.innerText.includes(${JSON.stringify(words)})`);
			await browser.wait(`document.querySelector("[data-providers-model-trigger]") !== null`);
			await browser.click("[data-providers-model-trigger]");
			await shot("1-none");
			await press("Add a model provider");
			await shot("2-add");
			await press("Claude Agent SDK");
			await says("claude auth login");
			await shot("3-signed-out");
			claude.signIn();
			await says("Signed in");
			await shot("4-signed-in");
			await press("Make");
			await browser.wait(`document.querySelector("[data-claude-make]") === null`);
			await browser.wait(`document.querySelector("[data-providers-model-trigger]:not([data-list-empty])") !== null`);
			await shot("5-made");
			await browser.click("[data-providers-model-trigger]");
			await says("Claude Haiku 4.5");
			await shot("6-picker");
			await press("Claude Haiku 4.5");
			await browser.type("[data-message]", "Say hello");
			await browser.click("[data-composer-send]");
			await says("Hello from Claude.");
			await shot("7-said");
			await browser.wait(`document.querySelector("[data-composer-send]") !== null`);
			await browser.type("[data-message]", "Count to three");
			await browser.click("[data-composer-send]");
			await says("One two");
			await shot("8-answering");
			assert.equal(running(claude.top).length, 1);
			await browser.click("[data-composer-stop]");
			await browser.wait(`document.querySelector("[data-composer-stop]") === null`);
			await browser.wait(`document.querySelector("[data-composer-send]") !== null`);
			for (let tries = 0; tries < 20 && running(claude.top).length > 0; tries++)
				await new Promise((resolve) => setTimeout(resolve, 100));
			assert.deepEqual(running(claude.top), [], "a Stop ends it");
			await browser.type("[data-message]", "Say hello again");
			await browser.click("[data-composer-send]");
			await browser.wait(`document.body.innerText.split("Hello from Claude.").length === 3`);
			await shot("9-went-on");
			const last = told(talked(claude.server.asked).at(-1));
			assert.match(last.join("\n"), /Say hello\n.*Hello from Claude\.\n.*Count to three.*Say hello again$/s);
			// Its Settings, from Pi's.
			if (BESIDE.length === 0) {
				if (size === "phone") await browser.click("[data-coding-rail-open]");
				// The drawer glides in: a press before it stands still lands on what is beside the gear.
				await browser.evaluate(`(async () => {
					let [last, same] = ["", 0];
					while (same < 20) {
						await new Promise((next) => requestAnimationFrame(next));
						const { left, top, width } = document.querySelector("[data-coding-pi-settings]")?.getBoundingClientRect() ?? {};
						const now = [left, top].join();
						same = width > 0 && left > 0 && now === last ? same + 1 : 0;
						last = now;
					}
				})()`);
				await browser.click("[data-coding-pi-settings]");
				await says("Session defaults");
				const row = `[...document.querySelectorAll("a, button")].find((e) => e.getBoundingClientRect().width > 0 && e.textContent.trim() === "Claude Agent SDK")`;
				await browser.wait(`${row} !== undefined`);
				await browser.evaluate(`${row}.setAttribute("data-row-of-it", "")`);
				await browser.click("[data-row-of-it]");
			} else {
				// Studio has the way there elsewhere: only how it looks is asked here.
				const [pi, thing] = await server.host.root(async (ctx) => {
					const workspace = await (await ctx.get(Things, {})).pi({}, ctx);
					const all = await ctx.get(ThingsList, { workspace, kind: ClaudeProvider.name, from: "" });
					const { rows } = await until(all.list, (now) => now.rows.length > 0, ctx);
					return [workspace, rows[0]?.thing];
				}, context);
				await page.open(`/w/${pi}/t/${thing}?app=${CodingApp}`);
			}
			await browser.wait(`document.querySelector("[data-claude-settings]") !== null`);
			await says("Models");
			await shot("10-settings");
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(server.errors, []);
		} finally {
			await close();
		}
	});
