// The conversation's row in Coding's sidebar: the first under its project though another session was used last, opened
// with one press and then marked as any open row, with Pi's own sidebar and with Studio's, on a desktop and on a phone. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// TASKS_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, Workspace, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const rowOf = (workspace: string) => `[data-coding-row="${workspace}"]`;
const HOME = "[data-tung-home]";

/** The sessions as Pi has them in the page. */
const inPage = `[...document.querySelectorAll('[data-coding-item-of="session"]')].map((item) => item.dataset.codingItem)`;
const slim = `[...document.querySelectorAll("[data-studio-slim-session]")].map((link) => link.dataset.studioSlimSession)`;

/** What stands in place of a row's name, and whether its box shows no more than that one line. */
const nameIn = (workspace: string) => `document.querySelector('${rowOf(workspace)} [data-coding-row-name]')`;
const label = (workspace: string) => `getComputedStyle(${nameIn(workspace)}, "::before").content`;
const oneLine = (workspace: string) =>
	`${nameIn(workspace)}.getBoundingClientRect().height <= parseFloat(getComputedStyle(${nameIn(workspace)}).lineHeight) + 1`;
/** Whether the title over the conversation says `name`. Pi has none on a desktop, where the sidebar says it. */
const titled = (name: string) =>
	`(document.querySelector("[data-studio-title], h1")?.textContent ?? "").includes(${JSON.stringify(name)})`;

type AXNode = {
	readonly nodeId: string;
	readonly role?: { readonly value: string };
	readonly name?: { readonly value: string };
	readonly childIds?: readonly string[];
};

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

describe("the conversation's row", { concurrency: 2 }, () => {
	for (const studio of [false, true])
		for (const viewport of [DESKTOP, PHONE]) {
			const phone = viewport === PHONE;
			const name = `${studio ? "studio" : "pi"}-${phone ? "phone" : "desktop"}`;
			it(`is first under its project: ${name}`, { skip: BROWSER_SKIP, timeout: 45_000 }, () =>
				walk(name, studio, phone),
			);
		}
});

async function walk(name: string, studio: boolean, phone: boolean) {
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
	/** What `workspace`'s row looks like once it is the open one, and nothing moves any more. */
	const look = async (workspace: string, scheme: string): Promise<Look> => {
		await browser.evaluate(`document.documentElement.dataset.colorScheme = "${scheme}"`);
		await browser.wait(there(`${rowOf(workspace)}[data-active]`));
		// The pointer is where the last press was: off the rows with it.
		await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 700, button: "none" });
		if (studio) await browser.wait(`${lookOf(workspace)}.card?.every((off) => off === 0) === true`);
		await browser.wait(`document.getAnimations().every((each) => each.playState !== "running")`);
		return browser.evaluate<Look>(lookOf(workspace));
	};
	const looks = async (workspace: string) => [await look(workspace, "dark"), await look(workspace, "light")];
	const shows = (session: string) =>
		browser.wait(`document.querySelector("[data-coding-session]")?.dataset.codingSession === "${session}"`);
	/** The sessions under each other as they are seen. */
	const seen = () =>
		browser.evaluate<string[]>(
			`[...document.querySelectorAll('[data-coding-item-of="session"]')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((item) => item.dataset.codingItem)`,
		);
	const marked = () =>
		browser.evaluate<string[]>(
			`[...document.querySelectorAll("[data-coding-row][data-active]")].filter((row) => row.checkVisibility()).map((row) => row.dataset.codingRow)`,
		);
	let project = "";
	try {
		const made = await server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const provider = await testModelProvider(
				server,
				{ workspace: pi, by: page.as, script: ["Fine.", "Good.", "Yes."] },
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
			const session = async (workspace: WorkspaceId, name: string) =>
				(await makeWorkspace(things, SessionWorkspace, { workspace, name, input: {}, by }, ctx)).workspace;
			// Another project over it, for the column that has all sessions in one list.
			const { workspace: books } = await makeWorkspace(
				things,
				Project,
				{ workspace: pi, name: "Books", input, by },
				ctx,
			);
			return { books, project: shop, own: await session(shop, "Dark mode"), else: await session(books, "Index") };
		}, context);
		project = made.project;
		const { own } = made;
		await page.open(`/?app=${CodingApp}`);

		// The project, then its conversation, begun from its page.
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
		const open = await looks(session);
		assert.deepEqual(await marked(), [session], "the project's row isn't marked");
		// Its row says what it is under the project's name, which the page has over it.
		await browser.wait(`${label(session)} === ${JSON.stringify('"Conversation" / "Conversation"')}`);
		assert.ok(await browser.evaluate(`${oneLine(session)}`), "nothing but that shows");
		if (phone) await browser.back();
		if (phone || studio) await browser.wait(titled("Shop"));
		await shot("title");
		await sidebar();
		await shot("open");

		// Another session is used after it, so Pi has that one first.
		await browser.click(`${rowOf(own)} [data-coding-row-name]`);
		await shows(own);
		await browser.type("[data-coding-session] [data-message]", "Try dark mode");
		await browser.click("[data-coding-session] [data-composer-send]");
		await browser.wait(`${inPage}.indexOf("${own}") < ${inPage}.indexOf("${session}")`);
		await sidebar();
		await browser.click(`[data-coding-fold="${made.books}"]`);
		await browser.wait(there(rowOf(made.else)));
		assert.deepEqual(await seen(), [made.else, session, own]);
		assert.deepEqual(await looks(own), open, "the conversation's row is marked as any other");
		await shot("other");
		await browser.evaluate(`document.documentElement.dataset.colorScheme = "dark"`);
		await shot("other-dark");

		// The keyboard and a screen reader come to it first too.
		if (!phone) {
			await browser.evaluate(`document.querySelector('${rowOf(project)}').focus()`);
			const reached: string[] = [];
			while (!reached.includes(own) && reached.length < 12) {
				await browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", windowsVirtualKeyCode: 9 });
				reached.push(await browser.evaluate<string>(`document.activeElement.dataset.codingRow ?? ""`));
			}
			assert.deepEqual(
				reached.filter((row) => row !== ""),
				[session, own],
			);
			const { nodes } = (await browser.call("Accessibility.getFullAXTree")) as { nodes: AXNode[] };
			const byId = new Map(nodes.map((node) => [node.nodeId, node]));
			const read = (node: AXNode | undefined): string[] =>
				node === undefined
					? []
					: [
							...(node.role?.value === "link" ? [node.name?.value ?? ""] : []),
							...(node.childIds ?? []).flatMap((id) => read(byId.get(id))),
						];
			const names = read(nodes[0]).filter((each) => /^(Shop$|Conversation|Dark mode$)/.test(each));
			assert.deepEqual(
				names.map((each) => each.split(" ")[0]),
				["Shop", "Conversation", "Dark"],
				names.join(" | "),
			);
		}

		// One press opens it, and the project's name still opens the project's page.
		await browser.click(`${rowOf(session)} [data-coding-row-name]`);
		await shows(session);
		await sidebar();
		assert.deepEqual(await marked(), [session]);
		await browser.click(`${rowOf(project)} [data-coding-row-name]`);
		await browser.wait(there(`${HOME} [data-message]`));
		await sidebar();
		assert.deepEqual(await marked(), [project]);

		// The project gets another name: the conversation goes along, and one a person gave it is what its row says.
		const rename = (workspace: string, name: string) =>
			server.host.root(async (ctx) => {
				const place = await ctx.get(Workspace, { workspace: workspace as WorkspaceId });
				await withTicks(place, "rename")?.setName({ name }, ctx);
			}, context);
		await rename(project, "A bakery with a rather long name to it");
		await browser.click(`${rowOf(session)} [data-coding-row-name]`);
		await shows(session);
		if (phone || studio) await browser.wait(titled("A bakery with a rather long name to it"));
		await sidebar();
		await browser.wait(`${label(session)} !== "none"`);
		await shot("renamed");
		await rename(session, "Where I plan");
		await browser.wait(`${label(session)} === "none"`);
		await shot("own-name");
		await rename(session, "Shop");
		await rename(project, "Shop");
		await browser.wait(`${label(session)} !== "none"`);
		if (phone) await browser.back();
		await page.open("/");
		if (studio)
			await browser.wait(
				`document.querySelector('[data-studio-card="${session}"] [data-studio-name]')?.textContent === "Shop"`,
			);
		await shot("home");
		await page.open(`/at/w/${session}?app=${CodingApp}`);
		await shows(session);
		if (phone) return;

		// The slim column has all sessions in one list: each project's in its place, also on a page opened with it.
		await browser.wait(there("[data-coding-rail-collapse]"));
		await browser.click("[data-coding-rail-collapse]");
		if (studio) {
			await browser.wait(`${slim}.length === 3`);
			assert.deepEqual(await browser.evaluate(slim), [made.else, session, own]);
			await page.open(`/at/w/${session}?app=${CodingApp}`);
			await browser.wait(`${slim}.join() === ${JSON.stringify([made.else, session, own].join())}`);
			await browser.click(`[data-studio-slim-session="${session}"]`);
			await browser.wait(there(`[data-studio-slim-session="${session}"][aria-current]`));
		}
		await shot("slim");
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(server.errors, []);
	} finally {
		await page.close(context);
		await rm(folder, { recursive: true, force: true });
	}
}
