// The replies in a project's own conversation as a person meets them: begun from the project's page, on a phone and a
// desktop, with and without Studio. Nothing of them shows there, not for a moment, until they are turned on in the
// project's menu, and then they stay. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; REPLIES_SHOTS=<folder>
// keeps screenshots.
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { flipIn } from "./menu.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const HOME = "[data-tung-home]";
const BOX = "[data-coding-session] [data-message]";
const REPLIES = ["Commit it", "Test it on a phone first"];
const KEY = "Shall I commit it, or test it on a phone first?";
const drawn = (says: string) =>
	`${says}\n\n\`\`\`openui-lang\nroot = Card([facts, Ask(["Show the diff", "Commit both"])])\nfacts = Facts([Fact("Tests", 24, "All pass", "success")])\n\`\`\``;
const SCRIPT = [
	// Every plugin's own request gets this one, and so does the first word said in a session.
	JSON.stringify({ key: KEY, replies: REPLIES, press: "Commit it" }),
	drawn("Here is what changed."),
	`The cart drawer no longer flickers. ${KEY}`,
	"Committed as 3f2a91c.",
];

const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const says = (text: string) =>
	`document.querySelector("[data-transcript]").textContent.includes(${JSON.stringify(text)})`;
const ANY = "[data-tung-replies], [data-tung-reply], [data-tung-mark], [data-tung-next]";
const pills = (...texts: string[]) =>
	`JSON.stringify([...document.querySelectorAll("[data-tung-reply]")].map((pill) => pill.textContent)) === ${JSON.stringify(JSON.stringify(texts))}`;
/** Counts how often anything of the replies came up, if only for a moment. */
const WATCH = `(() => {
	window.repliesSeen = document.querySelectorAll(${JSON.stringify(ANY)}).length;
	new MutationObserver((changes) => {
		for (const { addedNodes } of changes)
			for (const node of addedNodes)
				if (node instanceof Element && (node.matches(${JSON.stringify(ANY)}) || node.querySelector(${JSON.stringify(ANY)}))) window.repliesSeen++;
	}).observe(document, { subtree: true, childList: true });
})()`;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function walk(viewport: Viewport, studio: boolean, signal: AbortSignal) {
	const phone = viewport === PHONE;
	const page = await openPage(
		{
			plugins: [
				...["../", "../../tasks/", "../../worktrees/", "../../visuals/", "../../next/"].map(at),
				...(studio ? [at("../../studio/")] : []),
				TEST_MODEL_PROVIDER,
			],
			leaveOut: ["onboarding"],
			as: owner,
			viewport,
			colorScheme: "light",
		},
		context,
	);
	const { browser, server } = page;
	let closing: Promise<void> | undefined;
	const close = () => {
		closing ??= page.close(context);
		return closing;
	};
	// A test that ran out of time still waits in its page: closed, it ends, and the process with it.
	signal.addEventListener("abort", () => void close().catch(() => {}));
	const shot = async (name: string) => {
		if (process.env.REPLIES_SHOTS === undefined) return;
		await pause(700);
		const file = `project-${phone ? "phone" : "desktop"}${studio ? "-studio" : ""}-${name}.png`;
		await browser.screenshot(join(process.env.REPLIES_SHOTS, file));
	};
	try {
		const folder = await mkdtemp(join(tmpdir(), "replies-project-"));
		const project = await server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const provider = await testModelProvider(server, { workspace: pi, by: page.as, script: SCRIPT }, ctx);
			const input = { folder, model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
			const by = { kind: "person", person: page.as.person } as const;
			return (await makeWorkspace(things, Project, { workspace: pi, name: "Shop", input, by }, ctx)).workspace;
		}, context);
		const say = async (text: string) => {
			// A phone's message box is small under Studio until its keyboard sign is pressed.
			if (studio && viewport === PHONE) await browser.click("[data-studio-write]");
			await browser.type(BOX, text);
			await browser.wait(there("[data-composer-send]:not([data-disabled], :disabled)"));
			await browser.click("[data-coding-session] [data-composer-send]");
		};
		const flip = (stands: "on" | "off", name: string) =>
			flipIn(browser, project, stands, { phone, studio, shot: () => shot(name) });
		const seen = () => browser.evaluate<number>("window.repliesSeen");

		await page.open(`/?app=${CodingApp}`);
		const row = `[data-coding-row="${project}"]`;
		if (phone) await browser.click("[data-coding-rail-open]");
		await browser.wait(there(row));
		await pause(500);
		await browser.click(`${row} [data-coding-row-name]`);
		await browser.wait(there(`${HOME} [data-message]`));
		await browser.evaluate(WATCH);
		await browser.type(`${HOME} [data-message]`, "Fix the cart flicker.");
		await browser.click(`${HOME} [data-composer-send]`);
		await browser.wait(there(BOX));
		await browser.wait(says("Commit it"));
		await say("What changed?");
		await browser.wait(`${says("Here is what changed.")} && ${there("[data-tung-ask]")}`);
		await pause(1_200);
		assert.equal(await seen(), 0, "nothing came up, if only for a moment");
		await browser.evaluate("document.activeElement.blur()");
		await shot("off");

		// Turned on, what the answer brought along comes, and the next answer's with it.
		await flip("off", "menu-off");
		await browser.wait(pills("Show the diff", "Commit both"));
		await say("Go on.");
		await browser.wait(says("no longer flickers"));
		await browser.wait(`${pills(...REPLIES)} && ${there("[data-tung-mark]")}`);
		await browser.evaluate("document.activeElement.blur()");
		await shot("on");
		await browser.reload();
		await browser.wait(pills(...REPLIES));

		await flip("on", "menu-on");
		await browser.wait(`!(${there(ANY)})`);
		await browser.reload();
		await browser.wait(says("no longer flickers"));
		await browser.evaluate(WATCH);
		await pause(1_000);
		assert.equal(await seen(), 0, "off stays off");
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(server.errors, []);
	} finally {
		await close();
	}
}

/** Screenshots take a while. */
const timeout = process.env.REPLIES_SHOTS === undefined ? 45_000 : 110_000;

describe("the replies in a project's conversation", { concurrency: 2, skip: BROWSER_SKIP }, () => {
	for (const viewport of [PHONE, DESKTOP])
		for (const studio of [false, true])
			it(`on a ${viewport === PHONE ? "phone" : "desktop"}${studio ? " with Studio" : ""}`, { timeout }, (t) =>
				walk(viewport, studio, t.signal),
			);
});
