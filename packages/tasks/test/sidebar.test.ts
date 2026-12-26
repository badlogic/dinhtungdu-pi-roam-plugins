// A project's conversation has no row in Coding's sidebar: the project's own stands for it, marked as any other open row
// while it is open, and the way there is the project's page and the line over its message box. One a person pinned stays
// under Pinned. With Pi's own sidebar and with Studio's, on a desktop and on a phone. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// TASKS_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	MyMarks,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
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
import { faults } from "./faults.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const rowOf = (workspace: string) => `[data-coding-row="${workspace}"]`;
const HOME = "[data-tung-home]";
const LAST = `${HOME} [data-tung-conversation]`;

/** The sessions of the slim column a hidden sidebar leaves with Studio. */
const slim = `[...document.querySelectorAll("[data-studio-slim-session]")].map((link) => link.dataset.studioSlimSession)`;
/** Whether the title over the conversation says `name`. Pi has none on a desktop, where the sidebar says it. */
const titled = (name: string) =>
	`(document.querySelector("[data-studio-title], h1")?.textContent ?? "").includes(${JSON.stringify(name)})`;

/** Keeps the conversation at work until the test lets it go on. */
const WAITS = "until [ -e go ]; do sleep 0.1; done";

/** How a row looks: its whole line and its name, and where Studio's card lies from it. */
type Look = {
	readonly line: string;
	readonly name: readonly string[];
	readonly card: readonly [top: number, height: number] | null;
};
const lookOf = (workspace: string) => `(() => {
	const link = document.querySelector(${JSON.stringify(rowOf(workspace))});
	const line = link.closest("[class*='_rail_line']");
	const { color, fontWeight, backgroundColor, outlineStyle } = getComputedStyle(link);
	const card = document.querySelector("[data-studio-rail] > [aria-hidden]");
	const [at, box] = [card?.getBoundingClientRect(), line.getBoundingClientRect()];
	return {
		line: getComputedStyle(line).backgroundColor,
		name: [color, fontWeight, backgroundColor, outlineStyle],
		card: card?.hasAttribute("data-on") ? [Math.round(at.top - box.top), Math.round(at.height - box.height)] : null,
	};
})()`;

describe("a project's conversation in the sidebar", { concurrency: 2 }, () => {
	for (const studio of [false, true])
		for (const viewport of [DESKTOP, PHONE]) {
			const phone = viewport === PHONE;
			const name = `${studio ? "studio" : "pi"}-${phone ? "phone" : "desktop"}`;
			it(`is the project's row: ${name}`, { skip: BROWSER_SKIP, timeout: 45_000 }, ({ signal }) =>
				walk(name, studio, phone, signal),
			);
		}
});

async function walk(name: string, studio: boolean, phone: boolean, signal: AbortSignal) {
	const folder = await mkdtemp(join(tmpdir(), "tasks-sidebar-"));
	const page = await openPage(
		{
			plugins: [at("../"), at("../../worktrees/"), ...(studio ? [at("../../studio/")] : []), TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport: phone ? PHONE : DESKTOP,
			colorScheme: "light",
		},
		context,
	);
	const { browser, server } = page;
	// Node's limit doesn't stop a test, so what it opened is closed here too. The signal comes after a test that passed as well.
	let closing: Promise<void> | undefined;
	const close = () => {
		closing ??= page.close(context);
		return closing;
	};
	signal.addEventListener("abort", () => void close());
	const shot = async (what: string) => {
		if (process.env.TASKS_SHOTS === undefined) return;
		await new Promise((done) => setTimeout(done, 700));
		await browser.screenshot(join(process.env.TASKS_SHOTS, `sidebar-${name}-${what}.png`));
	};
	/** The sidebar is always there on a desktop, and a drawer over the page on a phone. */
	const sidebar = async () => {
		if (phone) await browser.click("[data-coding-rail-open]");
		await browser.wait(there(rowOf(project)));
		await still();
	};
	/** Once the row stands where it stood for some frames: a press on a drawer still on its way meets nothing. */
	const still = () =>
		browser.evaluate(`(async () => {
			for (let last, same = 0; same < 6; ) {
				await new Promise((done) => requestAnimationFrame(done));
				const { x, y } = document.querySelector(${JSON.stringify(rowOf(project))}).getBoundingClientRect();
				same = last === x + " " + y ? same + 1 : 0;
				last = x + " " + y;
			}
		})()`);
	const point = (x: number, y: number) =>
		browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none" });
	/** What `workspace`'s row looks like once it is the open one, and nothing moves any more. */
	const look = async (workspace: string, scheme: string): Promise<Look> => {
		await browser.evaluate(`document.documentElement.dataset.colorScheme = "${scheme}"`);
		await browser.wait(there(`${rowOf(workspace)}[data-active]`));
		if (studio) await browser.wait(`${lookOf(workspace)}.card?.every((off) => off === 0) === true`);
		await browser.wait(
			// But what turns for as long as something works.
			`document.getAnimations().every((each) => each.playState !== "running" || each.effect.getComputedTiming().endTime === Infinity)`,
		);
		return browser.evaluate<Look>(lookOf(workspace));
	};
	const looks = async (workspace: string) => [await look(workspace, "dark"), await look(workspace, "light")];
	const marked = () =>
		browser.evaluate<string[]>(
			`[...document.querySelectorAll("[data-coding-row][data-active]")].filter((row) => row.checkVisibility()).map((row) => row.dataset.codingRow)`,
		);
	/** What is drawn of the conversation in the sidebar. */
	const drawn = (session: string) =>
		browser.evaluate<number>(
			`[...document.querySelectorAll('${rowOf(session)}')].filter((row) => row.checkVisibility()).length`,
		);
	const shows = (session: string) =>
		browser.wait(`document.querySelector("[data-coding-session]")?.dataset.codingSession === "${session}"`);
	/** From wherever it is, as a person goes: the project's name, then the line over its message box. */
	const toConversation = async (session: string, says: string, what: string) => {
		await sidebar();
		await browser.click(`${rowOf(project)} [data-coding-row-name]`);
		await browser.wait(`document.querySelector("${LAST}")?.textContent.includes(${JSON.stringify(says)})`);
		if (phone) await browser.wait(`!${there("[data-coding-drawer]")}`);
		await shot(what);
		await browser.click(LAST);
		await shows(session);
	};
	let project = "";
	try {
		const made = await server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const provider = await testModelProvider(
				server,
				{ workspace: pi, by: page.as, script: ["Fine.", callAnswer("bash", { command: WAITS }), "Good."] },
				context,
			);
			const by = { kind: "person", person: page.as.person } as const;
			const input = { folder, model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
			const { workspace: shop } = await makeWorkspace(
				things,
				Project,
				{ workspace: pi, name: "Shop", input, by },
				ctx,
			);
			const { workspace: own } = await makeWorkspace(
				things,
				SessionWorkspace,
				{ workspace: shop, name: "Dark mode", input: {}, by },
				ctx,
			);
			return { project: shop, own };
		}, context);
		project = made.project;
		const { own } = made;
		await page.open(`/?app=${CodingApp}`);

		// The project, then its conversation, then the sidebar.
		await sidebar();
		await browser.click(`${rowOf(project)} [data-coding-row-name]`);
		await browser.wait(there(`${HOME} [data-message]`));
		await browser.type(`${HOME} [data-message]`, "A cart people like");
		await browser.click(`${HOME} [data-composer-send]`);
		await browser.wait(there("[data-coding-session]"));
		const session = await browser.evaluate<string>(
			`document.querySelector("[data-coding-session]").dataset.codingSession`,
		);
		await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("Fine.")`);
		await sidebar();
		const open = await looks(project);
		assert.deepEqual(await marked(), [project]);
		assert.equal(await drawn(session), 0, "no row of its own");
		await shot("light");
		await browser.evaluate(`document.documentElement.dataset.colorScheme = "dark"`);
		await shot("dark");

		// Folded, the conversation has no row to go by: the project's is the open one all the same.
		await browser.click(`[data-coding-fold="${project}"]`);
		await browser.wait(`!${there(rowOf(own))}`);
		await point(2, 700);
		assert.deepEqual(await looks(project), open);
		await shot("folded");
		await browser.click(`[data-coding-fold="${project}"]`);
		await browser.wait(there(rowOf(own)));

		// Pointed at, it is filled as another open row pointed at is.
		const pointed = async (workspace: string) => {
			const box = await browser.box(rowOf(workspace));
			await point(box.x + box.width / 2, box.y + box.height / 2);
			return look(workspace, "light");
		};
		const over = phone ? undefined : await pointed(project);
		await shot("pointed");

		// A session's own row is the measure. It takes the mark over, and gives it back.
		await browser.click(`${rowOf(own)} [data-coding-row-name]`);
		await browser.wait(`document.querySelector("[data-coding-session]")?.dataset.codingSession === "${own}"`);
		if (phone) await sidebar();
		if (over !== undefined) assert.deepEqual(over, await pointed(own));
		await point(2, 700);
		assert.deepEqual(open, await looks(own));
		assert.deepEqual(await marked(), [own]);
		await shot("other");

		// Straight to the conversation from there, and by its address.
		if (phone) await browser.back(); // The drawer closes.
		await browser.back();
		await browser.wait(`document.querySelector("[data-coding-session]")?.dataset.codingSession !== "${own}"`);
		await sidebar();
		assert.deepEqual(await looks(project), open);
		await page.open(`/at/w/${session}?app=${CodingApp}`);
		await browser.wait(there("[data-coding-session]"));
		await sidebar();
		assert.deepEqual(await looks(project), open);

		// Back at the project's home the mark is Pi's own, and stays.
		await browser.click(`${rowOf(project)} [data-coding-row-name]`);
		await browser.wait(there(HOME));
		await browser.wait(`!${there(`${rowOf(project)}[aria-current="true"]`)}`);
		await sidebar();
		await point(2, 700);
		assert.deepEqual(await looks(project), open);

		// The way there from another session: while the conversation rests, and while it works.
		const away = async () => {
			await browser.click(`${rowOf(own)} [data-coding-row-name]`);
			await shows(own);
		};
		await away();
		await toConversation(session, "Fine.", "way-idle");
		await browser.type("[data-coding-session] [data-message]", "And a till");
		await browser.click("[data-coding-session] [data-composer-send]");
		await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("And a till")`);
		await sidebar();
		assert.equal(await drawn(session), 0, "none while it works either");
		assert.deepEqual(await looks(project), open);
		await away();
		await toConversation(session, "Running until", "way-working");
		assert.ok(!(await browser.evaluate(`document.querySelector("[data-transcript]").textContent.includes("Good.")`)));
		await writeFile(join(folder, "go"), "");
		await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("Good.")`);

		// It is called as its project is, over it and on Home.
		await server.host.root(async (ctx) => {
			const place = await ctx.get(Workspace, { workspace: project as WorkspaceId });
			await withTicks(place, "rename")?.setName({ name: "Bakery" }, ctx);
		}, context);
		if (phone || studio) await browser.wait(titled("Bakery"));
		await shot("title");
		if (studio) {
			await page.open("/");
			// There the project stands for it, once: its page is behind the row, or the answer nobody has read yet.
			const names = `[...document.querySelectorAll("[data-studio-home] [data-studio-name]")].map((one) => one.textContent)`;
			await browser.wait(`${names}.filter((one) => one === "Bakery").length === 1`);
			assert.equal(await browser.evaluate(there(`[data-studio-card="${session}"]`)), false);
			await shot("home");
			await page.open(`/at/w/${session}?app=${CodingApp}`);
			await shows(session);
		}

		// The slim column leaves it out too, also on a page that opens with it.
		if (studio && !phone) {
			await browser.click("[data-coding-rail-collapse]");
			await browser.wait(`${slim}.length > 0`);
			assert.deepEqual(await browser.evaluate(slim), [own]);
			await page.open(`/at/w/${session}?app=${CodingApp}`);
			await browser.wait(`${slim}.join() === "${own}"`);
			await shot("slim");
			await browser.click("[data-coding-rail-open], [data-coding-rail-collapse]");
		}

		// Pinned, it stands where the person put it, and is the one open row.
		const pin = async (value: boolean) =>
			(await server.client(page.as, context)).root(async (ctx) => {
				const marks = await ctx.get(MyMarks, {});
				await marks.set(
					{ workspace: session as WorkspaceId, row: session as WorkspaceId, mark: "pi.coding.pinned", value },
					ctx,
				);
			}, context);
		await sidebar();
		await pin(true);
		await browser.wait(there(`[data-coding-pinned] ${rowOf(session)}[data-active]`));
		await browser.wait(`!${there(`${rowOf(project)}[data-active]`)}`);
		assert.equal(await drawn(session), 1);
		assert.deepEqual(await marked(), [session]);
		await shot("pinned");
		await pin(false);
		await browser.wait(there(`${rowOf(project)}[data-active]`));
		assert.equal(await drawn(session), 0);
		assert.deepEqual(await marked(), [project]);
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(faults(server.errors), []);
	} finally {
		await close();
		await rm(folder, { recursive: true, force: true });
	}
}
