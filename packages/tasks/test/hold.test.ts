// A finger, and a mouse, on a project's row in Coding's sidebar: a tap opens the project's page, a hold its conversation
// before it lifts, and lifting opens nothing more; moving scrolls or drags. On a wide screen a
// finger's long press is Pi's. In a file of its own, as a page behind
// another doesn't answer a finger. With Pi's own sidebar and with Studio's. Skipped without PI_ROAM_BROWSER_TESTS=1 and
// CHROMIUM_BIN; TASKS_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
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

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const rowOf = (workspace: string) => `[data-coding-row="${workspace}"]`;
const homeOf = (workspace: string) => `[data-tung-home="${workspace}"]`;
const HELD = "[data-tung-held]";
const MENUS = "[data-coding-context-menu], [data-coding-menu], [data-coding-menu-sheet]";
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** Longer than a hold takes, and than any menu of a long press. */
const LONG = 700;

type At = { readonly x: number; readonly y: number };

/** Two projects, the first with its conversation begun, and the page on the second's home. */
async function shop(name: string, viewport: Viewport, studio: boolean, signal: AbortSignal) {
	const folder = await mkdtemp(join(tmpdir(), "tasks-hold-"));
	const page = await openPage(
		{
			plugins: [at("../"), at("../../worktrees/"), ...(studio ? [at("../../studio/")] : []), TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport,
			colorScheme: "light",
		},
		context,
	);
	let closing: Promise<void> | undefined;
	const close = () => {
		closing ??= page.close(context).finally(() => rm(folder, { recursive: true, force: true }));
		return closing;
	};
	signal.addEventListener("abort", () => void close());
	const { browser, server } = page;
	const phone = viewport.phone;
	const { project, bare } = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const provider = await testModelProvider(server, { workspace: pi, by: page.as, script: ["Fine."] }, context);
		const by = { kind: "person", person: page.as.person } as const;
		const input = { folder, model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
		const make = async (name: string) =>
			(await makeWorkspace(things, Project, { workspace: pi, name, input, by }, ctx)).workspace;
		return { project: await make("Shop"), bare: await make("Bakery") };
	}, context);
	/** Once `selector` stands where it is to: a press on what still slides in, the drawer or a sheet, meets something else. */
	const rests = async (selector: string) => {
		await browser.settled(selector);
		await browser.evaluate(`(async () => {
			for (let last, same = 0; same < 6; ) {
				await new Promise((done) => requestAnimationFrame(done));
				const { x, y } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
				same = last === x + " " + y ? same + 1 : 0;
				last = x + " " + y;
			}
		})()`);
	};
	/** The sidebar is always there on a desktop, and a drawer over the page on a phone. */
	const sidebar = async () => {
		if (phone) await browser.click("[data-coding-rail-open]");
		await rests(rowOf(project));
	};
	const middle = async (workspace: string): Promise<At> => {
		const { x, y, width, height } = await browser.box(rowOf(workspace));
		return { x: x + width / 2, y: y + height / 2 };
	};
	const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", ...touchPoints: readonly At[]) =>
		browser.call("Input.dispatchTouchEvent", { type, touchPoints });
	const mouse = (type: "mousePressed" | "mouseMoved" | "mouseReleased", { x, y }: At, down = true) =>
		browser.call("Input.dispatchMouseEvent", {
			type,
			x,
			y,
			button: type === "mouseMoved" && !down ? "none" : "left",
			buttons: type === "mouseReleased" || !down ? 0 : 1,
			clickCount: type === "mouseMoved" ? 0 : 1,
		});
	const shot = async (what: string) => {
		if (process.env.TASKS_SHOTS !== undefined)
			await browser.screenshot(join(process.env.TASKS_SHOTS, `hold-${name}-${what}.png`));
	};
	const address = () => browser.evaluate<string>("location.pathname + location.search");
	const closed = () => browser.wait(`!${there("[data-coding-drawer]")}`);

	await page.open(`/?app=${CodingApp}`);
	await sidebar();
	await browser.click(`${rowOf(project)} [data-coding-row-name]`);
	await browser.wait(there(`${homeOf(project)} [data-message]`));
	if (phone) await closed();
	await browser.type(`${homeOf(project)} [data-message]`, "A cart people like");
	await browser.click(`${homeOf(project)} [data-composer-send]`);
	await browser.wait(`document.querySelector("[data-transcript]")?.textContent.includes("Fine.")`);
	const session = await browser.evaluate<string>(
		`document.querySelector("[data-coding-session]").dataset.codingSession`,
	);
	/** The page of `workspace`'s project, as a press on its row opens it. */
	const toHome = async (workspace: string) => {
		await sidebar();
		await browser.click(`${rowOf(workspace)} [data-coding-row-name]`);
		await browser.wait(there(homeOf(workspace)));
		if (phone) await closed();
	};
	const inConversation = () => browser.wait(there(`[data-coding-session="${session}"]`));
	/** Nothing of a hold is left, and the page stays where it is. */
	const nothingMore = async () => {
		const before = await address();
		await wait(LONG);
		assert.equal(await address(), before);
		assert.equal(await browser.evaluate(there(`${HELD}, ${MENUS}`)), false);
		assert.equal(await browser.evaluate("getSelection().toString()"), "");
	};
	return {
		...{ page, browser, project, bare, session, close, rests, sidebar, middle, touch, mouse, shot, address, closed },
		...{ toHome, inConversation, nothingMore },
	};
}

for (const studio of [false, true]) {
	const look = studio ? "studio" : "pi";

	it(`a finger on a project's row: ${look}`, { skip: BROWSER_SKIP, timeout: 45_000 }, async ({ signal }) => {
		const all = await shop(`${look}-phone`, PHONE, studio, signal);
		const {
			browser,
			project,
			bare,
			rests,
			sidebar,
			middle,
			touch,
			shot,
			closed,
			toHome,
			inConversation,
			nothingMore,
		} = all;
		try {
			await browser.evaluate(
				`window.buzzed = []; Object.defineProperty(navigator, "vibrate", { configurable: true, value: (ms) => window.buzzed.push(ms) })`,
			);
			// A tap: the project's page.
			await sidebar();
			await touch("touchStart", await middle(project));
			await touch("touchEnd");
			await browser.wait(there(homeOf(project)));
			await closed();

			// A hold: the conversation, with the finger still down; lifted, nothing more.
			await sidebar();
			await touch("touchStart", await middle(project));
			await browser.wait(there(HELD));
			await wait(150);
			await shot("held");
			await inConversation();
			await closed();
			await nothingMore();
			await touch("touchEnd");
			await nothingMore();
			assert.deepEqual(await browser.evaluate("window.buzzed"), [10]);
			await shot("opened");

			// Held while it is open already, the sidebar closes all the same; the tap after it is a tap.
			await sidebar();
			await touch("touchStart", await middle(project));
			await closed();
			await touch("touchEnd");
			await inConversation();
			await sidebar();
			await touch("touchStart", await middle(project));
			await touch("touchEnd");
			await browser.wait(there(homeOf(project)));
			await closed();

			// Without a conversation, its page.
			await sidebar();
			await touch("touchStart", await middle(bare));
			await browser.wait(there(homeOf(bare)));
			await closed();
			await touch("touchEnd");
			await nothingMore();

			// A finger that moves holds nothing, and one the browser takes for a scroll neither.
			await sidebar();
			const from = await middle(project);
			await touch("touchStart", from);
			await touch("touchMove", { x: from.x, y: from.y + 14 });
			await touch("touchMove", { x: from.x, y: from.y + 60 });
			await nothingMore();
			await touch("touchEnd");
			assert.ok(await browser.evaluate(there(homeOf(bare))));
			await touch("touchStart", from);
			await browser.wait(there(HELD));
			await touch("touchCancel");
			await nothingMore();

			// Its own menu is where it was, with the way there in words.
			await browser.click(`[data-coding-item="${project}"] [data-coding-more]`);
			const entry = `[data-coding-menu-sheet] [data-coding-action="tung.tasks.open-conversation"]`;
			await rests(entry);
			assert.equal(
				await browser.evaluate(`document.querySelector(${JSON.stringify(entry)}).textContent`),
				"Open conversation",
			);
			await shot("menu");
			// The sheet grows once more as its last actions come: a press before that meets the one under it.
			await wait(400);
			await browser.settled(entry);
			await browser.click(entry);
			await inConversation();
			await closed();
			await toHome(bare);
			assert.deepEqual(browser.errors, []);
		} finally {
			await all.close();
		}
	});

	it(`a mouse on a project's row: ${look}`, { skip: BROWSER_SKIP, timeout: 45_000 }, async ({ signal }) => {
		const all = await shop(`${look}-desktop`, DESKTOP, studio, signal);
		const { browser, project, bare, middle, mouse, touch, shot, toHome, inConversation, nothingMore } = all;
		try {
			// Held: the conversation; let go, nothing more. Held on a project without one: its page.
			await toHome(bare);
			const row = await middle(project);
			const scale = `getComputedStyle(document.querySelector('${rowOf(project)}').parentElement).scale`;
			await mouse("mouseMoved", row, false);
			await mouse("mousePressed", row);
			await browser.wait(there(HELD));
			await wait(150);
			await shot("held");
			assert.notEqual(await browser.evaluate(scale), "none", "it presses in");
			await inConversation();
			await mouse("mouseReleased", row);
			await nothingMore();
			// Open already, it only fills.
			await mouse("mousePressed", row);
			await browser.wait(there(`${HELD}[data-active]`));
			assert.equal(await browser.evaluate(scale), "none");
			await mouse("mouseReleased", row);
			await toHome(bare);
			const other = await middle(bare);
			await mouse("mouseMoved", other, false);
			await mouse("mousePressed", other);
			await browser.wait(there(homeOf(bare)));
			await mouse("mouseReleased", other);
			await nothingMore();

			// Moved at once it is a drag, however long, with what Pi gives it.
			await browser.evaluate(
				`window.dragged = []; addEventListener("dragstart", (event) => setTimeout(() => window.dragged.push(event.defaultPrevented ? "no" : "yes"))); document.addEventListener("dragstart", (event) => window.dragged.push([...event.dataTransfer.types].includes("text/uri-list")))`,
			);
			await browser.drag(rowOf(project), row.x + 300, row.y + 200, () => wait(LONG));
			assert.deepEqual(await browser.evaluate("window.dragged"), [true, "yes"]);
			assert.ok(await browser.evaluate(there(homeOf(bare))), "and opens nothing");

			// A press opens the project's page, right after too.
			await browser.click(`${rowOf(project)} [data-coding-row-name]`);
			await browser.wait(there(homeOf(project)));

			// The right button has the menu, by the keyboard too, with the way there in words.
			await browser.evaluate(
				`document.querySelector('${rowOf(project)}').dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: ${row.x}, clientY: ${row.y} }))`,
			);
			const entry = `[data-coding-action="tung.tasks.open-conversation"]`;
			await browser.settled(`[data-coding-context-menu] ${entry}`);
			await shot("menu");
			await browser.escape();
			await browser.wait(`!${there("[data-coding-context-menu]")}`);
			await browser.evaluate(`document.querySelector('${rowOf(project)}').focus()`);
			for (const type of ["rawKeyDown", "keyUp"])
				await browser.call("Input.dispatchKeyEvent", {
					...{ type, key: "F10", code: "F10", windowsVirtualKeyCode: 121, modifiers: 8 },
				});
			await browser.settled(`[data-coding-menu] ${entry}`);
			await browser.evaluate(`document.querySelector('[data-coding-menu] ${entry}').focus()`);
			await browser.enter();
			await inConversation();

			// A finger on a wide screen: its long press is Pi's, with the way there in the menu it opens.
			await toHome(bare);
			await browser.call("Emulation.setTouchEmulationEnabled", { enabled: true });
			await touch("touchStart", row);
			await browser.settled(`[data-coding-context-menu] ${entry}`);
			await touch("touchEnd");
			await wait(LONG);
			assert.ok(await browser.evaluate(there(homeOf(bare))), "nothing opened by itself");
			await browser.evaluate(`document.querySelector('[data-coding-context-menu] ${entry}').click()`);
			await inConversation();
			assert.deepEqual(browser.errors, []);
		} finally {
			await all.close();
		}
	});
}
