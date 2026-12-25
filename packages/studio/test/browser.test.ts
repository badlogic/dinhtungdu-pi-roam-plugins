// The whole way round, as a person goes: Home, a session, another app, back, and what needs them, on a desktop and on a
// phone. It also finds the parts of Pi's the look names by class, so an update that renames one fails here and doesn't
// quietly leave that part as it was. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN.
import assert from "node:assert/strict";
import { it } from "node:test";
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
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { TutorSpace } from "../../tutor/contract.ts";
import { folderIn } from "../folder.ts";
import { StudioHome } from "../plugin.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const PLUGINS = [at("../"), at("../../tutor/"), TEST_MODEL_PROVIDER];
const TUTOR = "tung.tutor.app";
const FIELD = "[data-composer-field] [contenteditable], [data-composer-field] textarea";
const app = (id: string) => `[data-studio-app="${id}"]`;
const card = (id: string) => `[data-studio-card="${id}"]`;

/** A Pi with a project, a session that slept off and one whose second answer the person hasn't seen. */
async function open(viewport: Viewport) {
	const page = await openPage(
		{ plugins: PLUGINS, leaveOut: ["onboarding"], as: owner, viewport, colorScheme: "light" },
		context,
	);
	const { browser, server } = page;
	const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const script = ["On it.", callAnswer("bash", { command: "sleep 2" }), "I need your **merchant id**."];
	const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	// Another's answers: a plugin's tool, whose call shows as a card.
	const card = [callAnswer("codemode", { code: "await tools.pi__control__plugins__apply({});" }), "Applied."];
	const other = await testModelProvider(
		server,
		{ workspace: pi, by: page.as, name: "Applier", script: card },
		context,
	);
	const made = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: page.as.person } as const;
		const input = { folder: "/tmp", model };
		const { workspace: shop } = await makeWorkspace(things, Project, { workspace: pi, name: "shop", input, by }, ctx);
		const session = async (workspace: WorkspaceId, name: string, own?: typeof model) => {
			const input = own === undefined ? {} : { model: own };
			return (await makeWorkspace(things, SessionWorkspace, { workspace, name, input, by }, ctx)).workspace;
		};
		// Another app's place, with a session of its own in it: nobody's here but that app's.
		const { workspace: tutor } = await makeWorkspace(
			things,
			TutorSpace,
			{ workspace: pi, name: "Tutor", input: {}, by },
			ctx,
		);
		return {
			lesson: await session(tutor, "System Programming"),
			applies: await session(shop, "Apply it", { ...model, provider: other }),
			quiet: await session(pi, "Compare desks"),
			asks: await session(shop, "Add Apple Pay"),
		};
	}, context);
	const say = async (text: string) => {
		await browser.wait(`document.querySelector(${JSON.stringify(FIELD)}) !== null`);
		await browser.click(FIELD);
		await browser.type(FIELD, text);
		// By its button: on a phone Enter is a new line.
		await browser.wait(`document.querySelector("[data-composer-send]:not([data-disabled], :disabled)") !== null`);
		await browser.click("[data-composer-send]");
	};
	await page.open(`/at/w/${made.asks}?app=${CodingApp}`);
	await say("Add Apple Pay");
	await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("On it.")`);
	await say("Above the card form");
	await browser.wait(`document.querySelector('[data-studio-mood="working"], [data-mood="working"]') !== null`);
	return { page, made, say };
}

const appNow = (page: OpenedPage) =>
	page.browser.evaluate<string | null>(`new URLSearchParams(location.search).get("app")`);
const shows = (page: OpenedPage, id: string) =>
	page.browser.wait(`location.pathname.includes("${id}") && location.search.includes("${CodingApp}")`);
/** The name of the session shown, where the bar has it. */
const named = (page: OpenedPage, name: string) =>
	page.browser.wait(`document.querySelector("[data-studio-title]")?.textContent === ${JSON.stringify(name)}`);
const isHome = (page: OpenedPage) => page.browser.wait(`document.querySelector("[data-studio-home]") !== null`);

it("goes round Pi by its apps and by what needs the person, on a desktop", { skip: BROWSER_SKIP }, async () => {
	const { page, made } = await open(DESKTOP);
	const { browser } = page;
	try {
		// The apps are there by name, whatever the page.
		const names = () =>
			browser.evaluate<string[]>(`[...document.querySelectorAll("[data-studio-app]")].map((a) => a.textContent)`);
		assert.deepEqual(await names(), ["Home", "Coding", "Tutor"]);

		// Home, by its name: the session answers meanwhile, and stands first there.
		await browser.click(app(StudioHome));
		await isHome(page);
		await browser.wait(`document.querySelector('${card(made.asks)} [data-mood="wants"]') !== null`);
		await browser.wait(
			`document.querySelector('${card(made.asks)}').textContent.includes("I need your merchant id.")`,
		);
		assert.equal(
			await browser.evaluate(`document.querySelector("[data-studio-card]").dataset.studioCard`),
			made.asks,
		);

		// A session opens in Coding, not in Home.
		await browser.click(card(made.quiet));
		await shows(page, made.quiet);
		await named(page, "Compare desks");

		// Another app and back: where it was left.
		await browser.click(app(TUTOR));
		await browser.wait(`document.querySelector('${app(TUTOR)}[aria-current]') !== null`);
		assert.deepEqual(await names(), ["Home", "Coding", "Tutor"]);
		await browser.click(app(CodingApp));
		await shows(page, made.quiet);

		// What needs the person says so, takes them there, and is gone.
		await browser.wait(`document.querySelector("[data-studio-needs]")?.textContent === "Needs you"`);
		await browser.click("[data-studio-needs]");
		await shows(page, made.asks);
		await browser.wait(`document.querySelector("[data-studio-needs]") === null`);

		// One key goes home and back.
		const key = {
			key: "j",
			code: "KeyJ",
			windowsVirtualKeyCode: 74,
			modifiers: process.platform === "darwin" ? 4 : 2,
		};
		await browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...key });
		await isHome(page);
		await browser.wait(`document.querySelector('${card(made.asks)}') !== null`);
		await browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...key });
		await shows(page, made.asks);

		// With the sidebar hidden the sessions stay a press away.
		await browser.click("[data-coding-rail-collapse]");
		await browser.wait(`document.querySelector('[data-studio-slim-session="${made.asks}"][aria-current]') !== null`);
		// All of the slim column stands in the middle of its room, from the window's edge to the pane.
		const off = await browser.evaluate<number[]>(`(() => {
			const middle = document.querySelector("[data-pane-body]").getBoundingClientRect().left / 2;
			const column = document.querySelector("[data-coding-sidebar]");
			return [...column.querySelectorAll("[data-coding-compact-top] button, [data-studio-slim-session], [data-coding-rail-collapse]")]
				.map((each) => each.getBoundingClientRect())
				.map(({ left, right }) => (left + right) / 2 - middle);
		})()`);
		assert.ok(off.length >= 4 && off.every((each) => Math.abs(each) < 0.6), `off the middle by ${off}`);
		await browser.click(`[data-studio-slim-session="${made.quiet}"]`);
		await shows(page, made.quiet);
		await named(page, "Compare desks");
		await browser.click("[data-coding-rail-collapse]");
		await browser.wait(`document.querySelector("[data-studio-slim]") === null`);

		// Back goes back, step by step, through apps and sessions alike.
		await browser.back();
		await shows(page, made.asks);
		await browser.back();
		await isHome(page);
		await browser.forward();
		await shows(page, made.asks);

		// Pi's own address opens our Home, and what is begun there goes on in Coding.
		await page.open("/");
		await isHome(page);
		assert.equal(await appNow(page), StudioHome);
		await browser.wait(`document.querySelector(${JSON.stringify(FIELD)}) !== null`);
		await browser.type(FIELD, "Plan the release");
		await browser.enter();
		await browser.wait(`location.pathname.startsWith("/w/") && location.search.includes("${CodingApp}")`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

/** Where session `id`'s creature is seen, frame by frame, for a while from now on. */
const follow = (page: OpenedPage) =>
	page.browser.evaluate(`(() => {
		const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width]; };
		const from = performance.now();
		window.seen = [];
		window.ends = undefined;
		const look = () => {
			const copies = [...document.querySelectorAll("body > [data-studio-creature]")];
			// Its way as it is told to the browser: a slow machine draws few of its frames.
			for (const animation of copies.flatMap((copy) => copy.getAnimations())) {
				const ends = animation.effect.getKeyframes().map(({ transform }) => new DOMMatrix(transform));
				window.ends = [ends[0], ends.at(-1)].map(({ e, f }) => [e, f]);
			}
			window.seen.push({ copies: copies.map(box), hidden: document.querySelectorAll("[data-studio-away]").length });
			if (performance.now() - from < 1200) requestAnimationFrame(look);
			else window.done = true;
		};
		window.done = false;
		requestAnimationFrame(look);
		return true;
	})()`);

it("moves a session's creature from its row to the title bar and back to its row", { skip: BROWSER_SKIP }, async () => {
	for (const viewport of [DESKTOP, PHONE]) {
		const { page, made } = await open(viewport);
		const { browser } = page;
		type Box = [left: number, top: number, width: number];
		const box = (at: string) =>
			browser.evaluate<Box>(
				`(() => { const r = document.querySelector(${JSON.stringify(at)}).getBoundingClientRect(); return [r.left, r.top, r.width]; })()`,
			);
		const near = (a: Box | undefined, b: Box, by: number, what: string) =>
			assert.ok(a !== undefined && Math.hypot(a[0] - b[0], a[1] - b[1]) <= by, `${what}: ${a} by ${b}`);
		const row = `${card(made.asks)} [data-studio-creature]`;
		// A phone's bar is Pi's own: its creature is the one that stands beside the name.
		const title =
			viewport === DESKTOP
				? "[data-studio-title] [data-studio-creature]"
				: ":has(> * [data-studio-title], > [data-studio-title]) [data-studio-creature]";
		/** Goes, and says where it was last seen on its way: at its new place, from its old one. */
		const goes = async (from: string, go: () => Promise<unknown>, to: string) => {
			const start = await box(from);
			await follow(page);
			await go();
			await browser.wait("window.done === true");
			const seen = await browser.evaluate<{ copies: Box[]; hidden: number }[]>("window.seen");
			const moving = seen.flatMap(({ copies }) => copies);
			assert.ok(moving.length > 1, `it moved to ${to}`);
			assert.ok(
				seen.every(({ copies }) => copies.length < 2),
				"there is one of it",
			);
			const end = await box(to);
			const [first, last] = await browser.evaluate<[Box, Box]>("window.ends");
			near(first, start, 1, "it leaves from where it stood");
			near(last, end, 1, "it comes to where it stands");
			// All of its way is between the two: it goes nowhere else.
			const [low, high] = [Math.min(start[1], end[1]) - 2, Math.max(start[1], end[1]) + 2];
			assert.ok(
				moving.every(([, top]) => top >= low && top <= high),
				"it strays from its way",
			);
			assert.deepEqual(seen.at(-1), { copies: [], hidden: 0 });
		};
		const home = () => browser.click(app(StudioHome));
		try {
			await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("merchant id")`);
			await home();
			await browser.wait(`document.querySelector('${row}') !== null`);
			await new Promise((done) => setTimeout(done, 900));
			await goes(row, () => browser.click(card(made.asks)), title);
			await goes(title, () => browser.back(), row);
			await goes(row, () => browser.forward(), title);
			// The browser's own steps bring the name back to its place too, not to the bar's start.
			if (viewport === DESKTOP) {
				const [name, main] = [await box("[data-studio-title]"), await box("[data-coding-app] > main")];
				assert.ok(Math.abs(name[0] - main[0]) < 24, `the name stands over its page: ${name[0]} by ${main[0]}`);
			}
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	}
});

it("has the Inbox and Settings to themselves, from every app", { skip: BROWSER_SKIP }, async () => {
	for (const viewport of [DESKTOP, PHONE]) {
		const { page, made } = await open(viewport);
		const { browser } = page;
		const go = async (to: string) => {
			// Home is in a phone's dock, the rest under its Pi mark.
			if (viewport === PHONE && to !== app(StudioHome)) {
				await browser.click("[data-studio-apps]");
				await browser.wait(`document.querySelector('${to}') !== null`);
				await new Promise((done) => setTimeout(done, 250));
			}
			await browser.click(to);
		};
		const settings = `location.pathname.endsWith("/settings") && document.querySelector("[data-coding-app]") === null`;
		const inbox = `location.pathname.endsWith("/~inbox") && document.documentElement.hasAttribute("data-studio-alone")`;
		const lit = () =>
			browser.evaluate<string[]>(
				`[...document.querySelectorAll("[data-studio-app][aria-current], [data-studio-global][aria-current]")].map((each) => each.dataset.studioApp ?? each.dataset.studioGlobal)`,
			);
		try {
			for (const from of [CodingApp, TUTOR, StudioHome]) {
				await go(app(from));
				await browser.wait(`new URLSearchParams(location.search).get("app") === "${from}"`);
				await go('[data-studio-global="settings"]');
				await browser.wait(settings);
				if (viewport === DESKTOP) assert.deepEqual(await lit(), ["settings"]);
				await go('[data-studio-global="inbox"]');
				await browser.wait(inbox);
				if (viewport === DESKTOP) assert.deepEqual(await lit(), ["inbox"]);
				// Coding's own list and the way to it are no part of it.
				assert.equal(
					await browser.evaluate(
						`[...document.querySelectorAll("[data-coding-sidebar], [data-coding-rail-open]")].some((each) => each.getBoundingClientRect().width > 0)`,
					),
					false,
				);
			}
			// Neither is where Coding was left.
			await go(app(CodingApp));
			await shows(page, made.asks);
			// Pi's own way to its Settings, inside Coding, leads to the same place; a project's stay in Coding.
			await page.open(
				`/at/w/${await browser.evaluate<string>(`location.pathname.split("/")[2]`)}/-/~settings?app=${CodingApp}`,
			);
			await browser.wait(settings);
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	}
});

it("shows more of its places a layer at a time", { skip: BROWSER_SKIP }, async () => {
	const { page } = await open(DESKTOP);
	const { browser } = page;
	try {
		const state = () =>
			browser.evaluate<string>(`document.querySelector("[data-coding-things-switch]").dataset.codingThingsSwitch`);
		const words = () => browser.evaluate<string>(`document.querySelector("[data-coding-things-switch]").textContent`);
		const said = { none: "Sessions only", content: "With documents", all: "Everything" } as const;
		const next = { none: "content", content: "all", all: "none" } as const;
		let now = (await state()) as keyof typeof next;
		for (let turn = 0; turn < 3; turn++) {
			assert.equal(await words(), said[now]);
			await browser.click("[data-coding-things-switch]");
			now = next[now];
			await browser.wait(
				`document.querySelector("[data-coding-things-switch]").dataset.codingThingsSwitch === "${now}"`,
			);
		}
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it("shows a picture that was sent over the message's words", { skip: BROWSER_SKIP }, async () => {
	const { page } = await open(DESKTOP);
	const { browser } = page;
	try {
		await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("merchant id")`);
		// Pasted, as a screenshot is: 400 by 200.
		await browser.evaluate(`(async () => {
			const canvas = Object.assign(document.createElement("canvas"), { width: 400, height: 200 });
			canvas.getContext("2d").fillRect(0, 0, 400, 200);
			const picture = await new Promise((done) => canvas.toBlob(done, "image/png"));
			const data = new DataTransfer();
			data.items.add(new File([picture], "shot.png", { type: "image/png" }));
			const field = document.querySelector(${JSON.stringify(FIELD)});
			field.focus();
			field.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
		})()`);
		await browser.wait(`document.querySelector("[data-composer-field] [data-mention-type]") !== null`);
		await browser.type(FIELD, " too much space?");
		await browser.wait(`document.querySelector("[data-composer-send]:not([data-disabled], :disabled)") !== null`);
		await browser.click("[data-composer-send]");
		await browser.wait(`document.querySelector('[data-studio-picture=""]') !== null`);
		const seen = await browser.evaluate<{
			width: number;
			height: number;
			over: boolean;
			chip: number;
			whole: boolean;
		}>(`(() => {
			const picture = document.querySelector('[data-studio-picture=""]');
			const { width, height, bottom } = picture.getBoundingClientRect();
			const chip = document.querySelector("[data-mention-look]");
			const words = chip.closest("p");
			return {
				width: Math.round(width),
				height: Math.round(height),
				over: bottom <= words.getBoundingClientRect().top,
				chip: Math.round(chip.getBoundingClientRect().width),
				whole: words.textContent.includes("shot.png"),
			};
		})()`);
		// In its own shape, over the words; the chip gives it its place and still says it to whoever copies them.
		assert.deepEqual(seen, { width: 352, height: 176, over: true, chip: 1, whole: true });
		// A press is one on its chip: Pi's own full screen.
		await browser.click("[data-studio-picture]");
		await browser.wait(`document.querySelector('[role="dialog"] img') !== null`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it("puts a session away with one press, its menu still a right click away", { skip: BROWSER_SKIP }, async () => {
	const { page, made } = await open(DESKTOP);
	const { browser } = page;
	const row = (id: string) => `[data-studio-rail] [data-coding-row="${id}"]`;
	try {
		const line = `document.querySelector('${row(made.applies)}').closest('[class*="_rail_line"]')`;
		await browser.wait(`${line}.querySelector("[data-studio-archive]") !== null`);
		await browser.evaluate(`${line}.dataset.mine = ""`);
		// Its menu's button gives way to it; a project keeps its own.
		assert.equal(
			await browser.evaluate(`getComputedStyle(${line}.querySelector('[class*="_rail_reveal"]')).display`),
			"none",
		);
		const shop = `[...document.querySelectorAll("[data-studio-rail] [data-coding-row]")].find((each) => each.textContent.includes("shop")).closest('[class*="_rail_line"]')`;
		assert.equal(await browser.evaluate(`${shop}.querySelector("[data-studio-archive]") === null`), true);
		assert.equal(await browser.evaluate(`${shop}.querySelector("[data-coding-more]") !== null`), true);

		await browser.click("[data-mine] [data-studio-archive]");
		await browser.wait(`document.querySelector('${row(made.applies)}') === null`);
		// The one shown stays, and what was put away is in the Archive.
		await shows(page, made.asks);
		await browser.click("[data-coding-archive-name]");
		await browser.wait(
			`[...document.querySelectorAll("[data-coding-archived-row]")].some((each) => each.textContent.includes("Apply it"))`,
		);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it(
	"sets a field in a row as its value, and what stands round rows to their words",
	{ skip: BROWSER_SKIP },
	async () => {
		const { page } = await open(DESKTOP);
		const { browser } = page;
		/** Where the words of the first of `at` holding `words` start and end. */
		const words = (at: string, words: string) =>
			browser.evaluate<[start: number, end: number]>(`(() => {
			const each = [...document.querySelectorAll(${JSON.stringify(at)})].find((one) => one.textContent.startsWith(${JSON.stringify(words)}));
			const range = document.createRange();
			range.selectNodeContents(each);
			const { left, right } = range.getBoundingClientRect();
			return [left, right];
		})()`);
		const same = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) <= 1, `${what}: ${a} by ${b}`);
		try {
			await browser.click("[data-account]");
			await browser.wait(`document.querySelector("[data-me-name-field]") !== null`);
			await new Promise((done) => setTimeout(done, 500));
			type Field = { fill: string; end: number; top: number; bottom: number; side: number };
			const field = () =>
				browser.evaluate<Field>(`(() => {
				const input = document.querySelector("[data-me-name-field]");
				const [at, row] = [input, input.closest('[class*="_rows_row"]')].map((each) => each.getBoundingClientRect());
				const style = getComputedStyle(input);
				return {
					fill: style.backgroundColor,
					end: at.right - Number.parseFloat(style.paddingRight),
					top: at.top - row.top,
					bottom: row.bottom - at.bottom,
					side: row.right - at.right,
				};
			})()`);
			const rest = await field();
			assert.equal(rest.fill, "rgba(0, 0, 0, 0)", "filled in, it is no box");
			const [, owner] = await words('[role="dialog"] [class*="_rows_end"]', "Owner");
			same(rest.end, owner, "it ends where the values under it do");
			assert.ok(
				Math.max(rest.top, rest.bottom, rest.side) - Math.min(rest.top, rest.bottom, rest.side) <= 2,
				"one gap round it",
			);
			await browser.click("[data-me-name-field]");
			await new Promise((done) => setTimeout(done, 300));
			assert.notEqual((await field()).fill, rest.fill, "written in, it is one");
			const [title] = await words('[role="dialog"] h3', "Profile");
			const [label] = await words('[role="dialog"] [class*="_rows_label"]', "Role");
			same(title, label, "its page's title starts where its words do");

			// Pi's own Settings: a title of Pi's, and a note, by the rows between them.
			await page.open(await browser.evaluate<string>(`"/w/" + location.pathname.split("/")[2] + "/settings"`));
			await browser.wait(`document.querySelector("[data-things-share-actions] h3") !== null`);
			const [things] = await words('[class*="_rows_heading"]', "Things");
			same(
				(await words("[data-things-share-actions] h3", "People with access"))[0],
				things,
				"a title starts there too",
			);
			same(
				(await words('[data-things-share-links] [class*="_rows_noteText"]', "For people"))[0],
				things,
				"and a note",
			);
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	},
);

it("goes round on a phone with nothing but the page", { skip: BROWSER_SKIP }, async () => {
	const { page, made } = await open(PHONE);
	const { browser } = page;
	const inside = () => browser.evaluate<boolean>("document.documentElement.scrollWidth <= innerWidth");
	try {
		// The session's name is the title; with the conversation alone there are no tabs.
		await named(page, "Add Apple Pay");
		assert.equal(await browser.evaluate(`document.querySelector("[data-coding-strip]") === null`), true);
		// The pane's four corners are round alike: a point in each is the ground's, not the pane's or what is in it.
		const corners = `[[1, "top"], [innerWidth - 2, "top"], [1, "bottom"], [innerWidth - 2, "bottom"]].map(([x, end]) => {
			const main = document.querySelector("[data-frame] > main");
			const box = main.getBoundingClientRect();
			return main.contains(document.elementFromPoint(x, end === "top" ? box.top + 1 : box.bottom - 2));
		})`;
		assert.deepEqual(await browser.evaluate(corners), [false, false, false, false]);
		assert.ok(await inside());

		await browser.click(app(StudioHome));
		await isHome(page);
		assert.ok(await inside());
		await browser.wait(`document.querySelector('${card(made.quiet)}') !== null`);
		await browser.settled(card(made.quiet));
		await browser.click(card(made.quiet));
		await shows(page, made.quiet);
		await named(page, "Compare desks");

		// A press on the name lists what can be opened; what is opened gets a tab beside Chat.
		await browser.click("[data-studio-title]");
		const files = `[...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.startsWith("Files"))`;
		await browser.wait(`${files} !== undefined`);
		await browser.evaluate(`${files}.click()`);
		await browser.wait(`document.querySelectorAll("[data-coding-strip] [data-coding-chip]").length === 2`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it("goes anywhere from a phone's foot", { skip: BROWSER_SKIP }, async () => {
	const { page, made, say } = await open(PHONE);
	const { browser } = page;
	const docked = (id: string) => `[data-studio-docked="${id}"]`;
	const middle = (at: string) =>
		browser.evaluate<{ x: number; y: number }>(
			`(() => { const r = document.querySelector('${at}').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`,
		);
	const touch = (type: "touchStart" | "touchMove" | "touchEnd", at?: { x: number; y: number }) =>
		browser.call("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [at] });
	const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
	const held = () =>
		browser.evaluate<string | null>(`document.querySelector("[data-studio-held]")?.textContent ?? null`);
	/** The dock ends the window and the page ends on it. */
	const stands = async (where: string) => {
		const [page, top, bottom, window] = await browser.evaluate<number[]>(
			`(() => { const d = document.querySelector("[data-studio-dock]").getBoundingClientRect(); return [document.querySelector("[data-frame] > main").getBoundingClientRect().bottom, d.top, d.bottom, innerHeight]; })()`,
		);
		assert.deepEqual([page, bottom], [top, window], where);
	};
	try {
		await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("merchant id")`);
		await stands("a session");
		await browser.wait(`document.querySelector('${docked(made.quiet)}') !== null`);
		// Another app's stay in that app, here too.
		assert.equal(await browser.evaluate(`document.querySelector('${docked(made.lesson)}') === null`), true);

		// Any other session, and Home, in one press.
		await browser.click(docked(made.quiet));
		await shows(page, made.quiet);
		await browser.wait(`document.querySelector('${docked(made.quiet)}').getAttribute("aria-current") === "page"`);
		await browser.click(app(StudioHome));
		await isHome(page);
		await stands("Home");
		for (const to of [app(TUTOR), '[data-studio-global="settings"]']) {
			await browser.click("[data-studio-apps]");
			await browser.wait(`document.querySelector('${to}') !== null`);
			await pause(300);
			await browser.click(to);
			await pause(900);
			await stands(to);
		}

		// Held, it says its name; the finger goes along to another, and letting go goes there.
		await browser.click(docked(made.quiet));
		await shows(page, made.quiet);
		await pause(500);
		const [from, to] = [await middle(docked(made.quiet)), await middle(docked(made.asks))];
		await touch("touchStart", from);
		await pause(600);
		assert.equal(await held(), "Compare desks");
		for (let step = 1; step <= 8; step++)
			await touch("touchMove", { x: from.x + ((to.x - from.x) * step) / 8, y: from.y });
		await pause(100);
		assert.equal(await held(), "Add Apple Pay");
		await touch("touchEnd");
		await shows(page, made.asks);
		assert.equal(await held(), null);

		// Let go off the strip, it goes nowhere.
		await pause(500);
		const start = await middle(docked(made.quiet));
		await touch("touchStart", start);
		await pause(600);
		for (let step = 1; step <= 8; step++) await touch("touchMove", { x: start.x, y: start.y - step * 20 });
		await pause(100);
		assert.equal(await held(), null);
		await touch("touchEnd");
		await pause(500);
		await shows(page, made.asks);

		// A swipe along it is no hold, also where the page is too busy to see it at once.
		const swiped = await middle(docked(made.asks));
		await touch("touchStart", { x: swiped.x + 60, y: swiped.y });
		const busy = browser.evaluate(
			`(() => { const from = performance.now(); while (performance.now() - from < 700); })()`,
		);
		const moves = [40, 20, 10, 0].map((by) => touch("touchMove", { x: swiped.x + by, y: swiped.y }));
		await Promise.all([busy, ...moves]);
		const other = await middle(docked(made.quiet));
		await touch("touchMove", other);
		assert.equal(await held(), null);
		await touch("touchEnd");
		await pause(600);
		await shows(page, made.asks);

		// Who needs the person stands first, lit.
		await say("And now?");
		await browser.click(docked(made.quiet));
		await browser.wait(
			`document.querySelector("[data-studio-docked]")?.dataset.studioDocked === "${made.asks}" && document.querySelector('${docked(made.asks)} [data-mood="wants"]') !== null`,
		);

		// A keyboard that takes room from the page takes the dock's.
		await browser.size({ ...PHONE, height: PHONE.height - 320 });
		await browser.wait(`document.querySelector("[data-studio-dock]").getBoundingClientRect().height === 0`);
		await browser.size(PHONE);
		await browser.wait(`document.querySelector("[data-studio-dock]").getBoundingClientRect().height > 0`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it(
	"gives a view beside the conversation the page's margin on a phone, but what fills it",
	{ skip: BROWSER_SKIP },
	async () => {
		const { page } = await open(PHONE);
		const { browser } = page;
		/** Opens `name` from the session's own list, and says how far its first words stand from the screen's side. */
		const margin = async (name: string, is: string) => {
			await browser.click("[data-studio-title]");
			const entry = `[...document.querySelectorAll('[data-things-row-sheet] [class*="_rows_row"]')].find((row) => row.textContent === "${name}")`;
			await browser.wait(`${entry} !== undefined`);
			await new Promise((done) => setTimeout(done, 500));
			await browser.evaluate(`${entry}.click()`);
			await browser.wait(`document.querySelector('[data-coding-view] ${is}') !== null`);
			await new Promise((done) => setTimeout(done, 600));
			return browser.evaluate<number>(`(() => {
			const view = document.querySelector('[data-coding-view] ${is}').closest("[data-coding-view]");
			return Number.parseFloat(getComputedStyle(view).paddingLeft);
		})()`);
		};
		try {
			await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("merchant id")`);
			// Any view: Pi leaves its room to it, and Changes, a document and most plugins' take none.
			assert.equal(await margin("Changes", "*"), 16);
			assert.equal(await margin("Files", '[class*="_rows_list"]'), 16);
			// Its rows stand out of the margin, off the screen's edge all the same.
			const rows = await browser.evaluate<number[]>(
				`(() => { const { left, right } = document.querySelector('[data-coding-view] [class*="_rows_list"]').getBoundingClientRect(); return [left, innerWidth - right].map(Math.round); })()`,
			);
			assert.deepEqual(rows, [8, 8]);
			assert.equal(await margin("Terminals", "[data-terminals-pane]"), 0);
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	},
);

it("keeps the session's name in its place, whatever is opened below it", { skip: BROWSER_SKIP }, async () => {
	const { page } = await open(DESKTOP);
	const { browser } = page;
	const at = () =>
		browser.evaluate<number[]>(
			`(() => { const box = document.querySelector("[data-studio-title] h1").getBoundingClientRect(); return [box.left, box.top, box.width].map(Math.round); })()`,
		);
	const tabs = `[...document.querySelectorAll("[data-studio-tab]")].map((tab) => tab.textContent)`;
	try {
		await named(page, "Add Apple Pay");
		// The conversation alone: its name, + beside it, and no tab to choose from.
		const name = await at();
		assert.deepEqual(await browser.evaluate(tabs), []);
		await browser.wait(`document.querySelector("[data-studio-title] [data-coding-add]") !== null`);
		// The sidebar still starts at the window's top.
		assert.ok((await browser.box("[data-coding-new]")).y < 10);

		await browser.click("[data-coding-add]");
		const files = `[...document.querySelectorAll("[role=menuitem]")].find((item) => item.textContent.includes("Files"))`;
		await browser.wait(`${files} !== undefined`);
		await browser.evaluate(`${files}.click()`);
		await browser.wait(`${tabs}.length === 2`);
		assert.deepEqual(await browser.evaluate(tabs), ["Chat", "Files"]);
		assert.deepEqual(await at(), name);

		// Files dragged to the foot of the conversation: the views change places, the name doesn't.
		const [tab, chat] = [
			await browser.box('[data-studio-tab]:not([data-pane-tab="transcript"])'),
			await browser.box('[data-pane-body="transcript"], [data-pane="transcript"]'),
		];
		const mouse = (type: string, x: number, y: number) =>
			browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1 });
		await mouse("mousePressed", tab.x + 20, tab.y + tab.height / 2);
		await mouse("mouseMoved", tab.x, tab.y + 60);
		await mouse("mouseMoved", chat.x + chat.width / 2, chat.y + chat.height - 60);
		await mouse("mouseReleased", chat.x + chat.width / 2, chat.y + chat.height - 60);
		await browser.wait(
			`document.querySelectorAll("[data-pane-body]").length === 2 && [...document.querySelectorAll("[data-pane-body]")].every((body) => body.getBoundingClientRect().width > innerWidth / 2)`,
		);
		assert.deepEqual(await browser.evaluate(tabs), ["Chat", "Files"]);
		assert.deepEqual(await at(), name);

		// Files closed: as it was.
		await browser.evaluate(`document.querySelector("[data-pane-close]").click()`);
		await browser.wait(`${tabs}.length === 0`);
		assert.deepEqual(await at(), name);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it("shows Coding's sessions and no other app's, the same with the sidebar hidden", { skip: BROWSER_SKIP }, async () => {
	const { page, made } = await open(DESKTOP);
	const { browser } = page;
	const listed = `[...document.querySelectorAll("[data-studio-mood]")].filter((mark) => mark.closest("[data-coding-item]").getClientRects().length > 0).map((mark) => mark.closest("[class*=_rail_line]").querySelector("[data-coding-row]").dataset.codingRow)`;
	const slim = `[...document.querySelectorAll("[data-studio-slim-session]")].map((link) => link.dataset.studioSlimSession)`;
	try {
		await named(page, "Add Apple Pay");
		await browser.wait(`${listed}.length === 3`);
		const shown = await browser.evaluate<string[]>(listed);
		assert.ok(!shown.includes(made.lesson));
		await browser.click("[data-coding-rail-collapse]");
		await browser.wait(`${slim}.length > 0`);
		assert.deepEqual(await browser.evaluate(slim), shown, "the same sessions in the same order");
		// Shown again and hidden again, each at once: nothing takes a place of its own on the way.
		const places = `new Promise((done) => {
			const seen = [];
			const look = () => {
				const top = (selector) => document.querySelector(selector)?.getBoundingClientRect().top;
				seen.push([top("[data-coding-new]"), top("[data-studio-title] h1"), top("[data-pane-body]")].join());
				if (seen.length < 12) requestAnimationFrame(look);
				else done(new Set(seen).size);
			};
			document.querySelector("[data-coding-rail-collapse]").click();
			look();
		})`;
		for (let turns = 0; turns < 2; turns++) assert.ok((await browser.evaluate<number>(places)) <= 2);

		// A project folded away stays folded away.
		await browser.click("[data-coding-rail-collapse]");
		await browser.click(`[data-coding-row="${made.quiet}"]`);
		await shows(page, made.quiet);
		await browser.evaluate(`document.querySelector("[data-coding-fold]").click()`);
		await browser.wait(`${listed}.length === 1`);
		await browser.click("[data-coding-rail-collapse]");
		await browser.wait(`${slim}.length === 1`);
		assert.deepEqual(await browser.evaluate(slim), [made.quiet]);

		await browser.click(app(StudioHome));
		await isHome(page);
		await browser.wait(`document.querySelector('${card(made.quiet)}') !== null`);
		assert.equal(await browser.evaluate(`document.querySelector('${card(made.lesson)}')`), null);
		assert.ok(!(await browser.evaluate<string>("document.body.innerText")).includes("System Programming"));
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it("lets every page be read to its end, on a phone and on a desktop", { skip: BROWSER_SKIP }, async () => {
	const { page } = await open(DESKTOP);
	const { browser } = page;
	/** Whether the last element `selector` finds lies in the window. */
	const inSight = (selector: string) =>
		`(() => { const box = [...document.querySelectorAll(${JSON.stringify(selector)})].at(-1)?.getBoundingClientRect(); return box !== undefined && box.top >= 0 && box.bottom <= innerHeight; })()`;
	try {
		// Low windows, so that each of these runs past its foot.
		for (const viewport of [
			{ width: 390, height: 420, phone: true },
			{ width: 1000, height: 420, phone: false },
		]) {
			await browser.size(viewport);
			for (const [app, last] of [
				[StudioHome, "[data-studio-card]"],
				["pi.chrome.plugins", "[class*='_rows_row']"],
			] as const) {
				await page.open(`/?app=${app}`);
				await browser.wait(`document.querySelectorAll(${JSON.stringify(last)}).length > 1`);
				assert.equal(await browser.evaluate(inSight(last)), false, `${app} runs past the window`);
				// A finger's drags on the phone, a wheel's turns on the desktop. More than enough to get there: the
				// page moves a moment after the browser answers, so a still one says nothing.
				const drag = {
					x: viewport.width / 2,
					y: 360,
					yDistance: -250,
					speed: 2_400,
					gestureSourceType: viewport.phone ? "touch" : "mouse",
				};
				for (let drags = 0; drags < 60 && !(await browser.evaluate(inSight(last))); drags++)
					await browser.call("Input.synthesizeScrollGesture", drag);
				assert.equal(await browser.evaluate(inSight(last)), true, `${app} at ${viewport.width} scrolls to its end`);
			}
		}
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it("keeps what lights up off the pane's walls, and a card's ends even", { skip: BROWSER_SKIP }, async () => {
	const { page, made, say } = await open(DESKTOP);
	const { browser } = page;
	try {
		await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("merchant id")`);
		/** The least room between the pane's walls and the band a line lights up. */
		const room = `(() => {
			const pane = document.querySelector("[data-pane-body]").getBoundingClientRect();
			const line = document.querySelector("[data-transcript-activity]");
			const [box, band] = [line.getBoundingClientRect(), getComputedStyle(line, "::before")];
			return Math.min(box.left + parseFloat(band.left) - pane.left, pane.right - box.right + parseFloat(band.right));
		})()`;
		for (const width of [1280, 1000, 800]) {
			await browser.size({ width, height: 900, phone: false });
			await browser.wait(`document.querySelector("[data-pane-body]").getBoundingClientRect().right <= innerWidth`);
			assert.ok((await browser.evaluate<number>(room)) >= 8, `at ${width}`);
		}

		await browser.size(DESKTOP);
		await page.open(`/at/w/${made.applies}?app=${CodingApp}`);
		await say("Apply it");
		await browser.wait(`document.querySelector("[class*='file-card-module_actions'] svg") !== null`);
		const ends = await browser.evaluate<{ left: number; right: number; icon: number; height: number }>(`(() => {
			const card = document.querySelector("[class*='file-card-module_root']");
			const box = card.getBoundingClientRect();
			const [first, last] = [...card.querySelectorAll("svg")].map((svg) => svg.getBoundingClientRect());
			return { left: first.left - box.left, right: box.right - last.right, icon: last.width, height: box.height };
		})()`);
		assert.deepEqual(ends, { left: 16, right: 16, icon: 16, height: 40 });
	} finally {
		await page.close(context);
	}
});

it("stands every row's marks in one column, and New among them", { skip: BROWSER_SKIP }, async () => {
	for (const viewport of [DESKTOP, PHONE]) {
		const { page } = await open(viewport);
		const { browser } = page;
		try {
			await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("merchant id")`);
			// As much room under what the composer is set to as over it.
			const room = await browser.evaluate<[over: number, under: number]>(`(() => {
				const box = (at) => document.querySelector(at).getBoundingClientRect();
				const foot = box("[data-composer-footer]");
				const middle = foot.top + foot.height / 2;
				return [middle - box('[class*="composer-module_inputGroup"]').bottom, box("[data-main-foot]").bottom - middle];
			})()`);
			assert.ok(Math.abs(room[0] - room[1]) <= 2, `room over and under: ${room}`);
			if (viewport === PHONE) {
				await browser.click("[data-coding-rail-open]");
				await new Promise((done) => setTimeout(done, 800));
			}
			type Row = {
				name: string;
				start: number;
				end: number | null;
				words: number;
				size: string;
				weight: string;
				high: number;
			};
			const rows = await browser.evaluate<Row[]>(`(() => {
				const list = document.querySelector("[data-studio-rail]");
				const middle = (e) => { const r = e.getBoundingClientRect(); return Math.round((r.left + r.width / 2) * 2) / 2; };
				const row = (name, line, words) => {
					const marks = [...line.querySelectorAll("svg")].filter((e) => e.getBoundingClientRect().width > 0);
					const at = document.createRange();
					at.selectNodeContents(words);
					const { fontSize, fontWeight } = getComputedStyle(words);
					return {
						name,
						start: middle(marks[0]),
						end: marks.length > 1 ? middle(marks.at(-1)) : null,
						words: Math.round(at.getBoundingClientRect().left),
						size: fontSize,
						weight: fontWeight,
						high: Math.round(line.getBoundingClientRect().height),
					};
				};
				const place = list.querySelector("[data-coding-fold]").closest('[class*="_rail_line"]');
				const layers = document.querySelector("[data-coding-things-switch]");
				return [
					row("New", list.querySelector("[data-studio-new]"), list.querySelector("[data-coding-new-label]")),
					row("a place", place, place.querySelector('[class*="_rail_name"]')),
					row("the layers", layers.closest("[data-coding-rail-foot]"), layers.querySelector("span")),
				];
			})()`);
			const [first, place, layers] = rows as [Row, Row, Row];
			for (const row of [first, layers]) {
				const { start, words, size, weight } = place;
				// A phone's drawer has nothing to hide it by, so nothing ends its foot.
				const end = row === layers && viewport === PHONE ? null : place.end;
				assert.deepEqual(
					{ ...row, high: 0, name: "" },
					{ start, end, words, size, weight, high: 0, name: "" },
					row.name,
				);
			}
			assert.equal(first.high, place.high, "New is as high as a row");
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	}
});

it("takes the field a session is begun in down to its conversation, alone", { skip: BROWSER_SKIP }, async () => {
	for (const viewport of [DESKTOP, PHONE]) {
		const { page } = await open(viewport);
		const { browser } = page;
		type Box = [left: number, top: number, width: number, height: number];
		type Seen = { field: number; copies: Box[]; creatures: number };
		const begin = async (from: "Home" | "New") => {
			if (viewport === PHONE && from === "New") {
				await browser.click("[data-coding-rail-open]");
				await new Promise((done) => setTimeout(done, 700));
			}
			await browser.click(from === "Home" ? app(StudioHome) : "[data-coding-new]");
			await browser.wait(`document.querySelector("[data-coding-start-composer] h2") !== null`);
			await new Promise((done) => setTimeout(done, 900));
			await browser.type(FIELD, `Begun at ${from}`);
			await browser.wait(`document.querySelector("[data-composer-send]:not([data-disabled], :disabled)") !== null`);
			await browser.evaluate(`(() => {
				const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
				const from = performance.now();
				window.seen = [];
				window.done = false;
				const look = () => {
					const fields = [...document.querySelectorAll('[class*="composer-module_inputGroup"]')]
						.filter((e) => e.getBoundingClientRect().height > 0 && getComputedStyle(e).opacity !== "0");
					const copies = fields.filter((e) => e.hasAttribute("data-studio-field"));
					const creatures = document.querySelectorAll("body > [data-studio-creature]").length;
					// Its way's end as it is told to the browser: a slow machine doesn't draw it.
					for (const animation of copies.flatMap((copy) => copy.getAnimations())) {
						const last = new DOMMatrix(animation.effect.getKeyframes().at(-1).transform);
						window.goal = [last.e, last.f, 0, 0];
					}
					window.seen.push({ field: fields.length, copies: copies.map(box), creatures });
					if (performance.now() - from < 3500) requestAnimationFrame(() => setTimeout(look, 0));
					else window.done = true;
				};
				requestAnimationFrame(() => setTimeout(look, 0));
			})()`);
			const start = await browser.evaluate<Box>(
				`(() => { const r = document.querySelector('[class*="composer-module_inputGroup"]').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`,
			);
			await browser.click("[data-composer-send]");
			await browser.wait("window.done === true");
			const seen = await browser.evaluate<Seen[]>("window.seen");
			const end = await browser.evaluate<Box>(
				`(() => { const r = document.querySelector('[data-main-foot] [class*="composer-module_inputGroup"]').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`,
			);
			const copies = seen.flatMap((each) => each.copies);
			const far = (a: Box | undefined, b: Box) =>
				a === undefined ? Number.POSITIVE_INFINITY : Math.hypot(a[0] - b[0], a[1] - b[1]);
			assert.ok(copies.length > 1, `it goes on from ${from}`);
			assert.ok(far(copies[0], start) < 40, `it leaves from where it stood: ${copies[0]} by ${start}`);
			const goal = await browser.evaluate<Box>("window.goal");
			assert.ok(far(goal, end) < 1.5, `it comes to where the next one stands: ${goal} by ${end}`);
			assert.ok(
				seen.every(({ creatures }) => creatures === 0),
				"nothing else moves",
			);
			// A frame may fall between the two; a page without a field is what this is against.
			assert.ok(seen.filter(({ field }) => field === 0).length <= 1, "there is always a field");
			assert.ok(seen.filter(({ field }) => field > 1).length <= 1, "and one");
			assert.equal(
				await browser.evaluate(`document.querySelectorAll("[data-studio-field], [data-studio-away]").length`),
				0,
			);
		};
		try {
			await begin("Home");
			await begin("New");
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	}
});

it(
	"keeps the row pointed at off the row in use, and a lock in the rows' last column",
	{ skip: BROWSER_SKIP },
	async () => {
		const { page, made } = await open(DESKTOP);
		const { browser } = page;
		try {
			const shop = await browser.evaluate<string>(
				`[...document.querySelectorAll("[data-studio-rail] [data-coding-row]")].find((row) => row.textContent.includes("shop")).dataset.codingRow`,
			);
			await page.open(`/at/w/${shop}/-/~settings?app=${CodingApp}`);
			await browser.wait(`document.querySelector("[data-things-private]") !== null`);
			await browser.evaluate(`document.querySelector("[data-things-private]").click()`);
			await browser.wait(`document.querySelector("[data-things-confirm-go]") !== null`);
			await browser.click("[data-things-confirm-go]");
			const mark = `document.querySelector('[data-studio-rail] [data-coding-row="${shop}"]')?.closest('[class*="_rail_line"]').querySelector("[data-coding-access]")`;
			await browser.wait(`${mark} != null`);
			const line = (id: string) =>
				browser.evaluate<{ top: number; bottom: number }>(
					`(() => { const r = document.querySelector('[data-studio-rail] [data-coding-row="${id}"]').closest('[class*="_rail_line"]').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; })()`,
				);
			const [one, next] = [await line(made.applies), await line(made.asks)].sort((a, b) => a.top - b.top);
			assert.ok(one !== undefined && next !== undefined && next.top - one.bottom >= 4, "rows stand apart");
			const middle = (at: string) =>
				browser.evaluate<number>(
					`(() => { const r = document.querySelector(${JSON.stringify(at)}).getBoundingClientRect(); return r.left + r.width / 2; })()`,
				);
			await browser.evaluate(`${mark}.setAttribute("data-mine", "")`);
			await browser.evaluate(
				`${mark}.closest('[class*="_rail_line"]').querySelector("[data-coding-more]").setAttribute("data-menu", "")`,
			);
			const column = await middle("[data-menu]");
			const lock = await middle("[data-mine]");
			assert.ok(Math.abs(lock - column) <= 1, `the lock stands in the menus' column: ${lock} by ${column}`);
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	},
);

it("lays Terminals out as a pane like the others, and tells one from another", { skip: BROWSER_SKIP }, async () => {
	const { page } = await open(DESKTOP);
	const { browser } = page;
	type Box = { left: number; top: number; right: number; bottom: number };
	const box = (at: string) =>
		browser.evaluate<Box>(
			`(() => { const { left, top, right, bottom } = document.querySelector(${JSON.stringify(at)}).getBoundingClientRect(); return { left, top, right, bottom }; })()`,
		);
	const same = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) <= 1, `${what}: ${a} by ${b}`);
	const listed = () =>
		browser.evaluate<string>(`getComputedStyle(document.querySelector("[data-terminals-list]")).display`);
	const add = async (at: string, count: number) => {
		await browser.click(at);
		await browser.wait(`document.querySelectorAll("[data-terminals-item]").length === ${count}`);
	};
	try {
		await browser.click("[data-coding-add]");
		const entry = `[...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent === "Terminals")`;
		await browser.wait(`${entry} !== undefined`);
		await browser.evaluate(`${entry}.click()`);
		await browser.wait(`document.querySelector("[data-terminals-none]") !== null`);
		assert.equal(await listed(), "none", "none are not listed");
		await add("[data-terminals-pane] button:not([data-terminals-new] *)", 1);
		assert.equal(await listed(), "flex");
		await add("[data-terminals-new]", 2);

		// Its view arrives with a small movement.
		await new Promise((done) => setTimeout(done, 700));
		// Its lines meet: the list's from the pane's top to the foot's, the foot's from wall to wall.
		const [pane, side, foot] = [
			await box("[data-pane-body]:has([data-terminals-pane])"),
			await box("[data-terminals-splitter]"),
			await box("[data-terminals-footer]"),
		];
		same(side.top, pane.top, "the list's line starts at the top");
		same(side.bottom, foot.top, "and ends on the foot's");
		same(foot.left, pane.left, "which starts at one wall");
		same(foot.right, pane.right, "and ends at the other");
		// Its rows are the sidebar's, New among them.
		const [row, place, plus] = [
			await box("[data-terminals-item]"),
			await box('[data-studio-rail] [class*="_rail_line"]'),
			await box("[data-terminals-new]"),
		];
		same(row.bottom - row.top, place.bottom - place.top, "as high as the sidebar's");
		same(plus.left, row.left, "New starts where they do");
		same(plus.bottom - plus.top, row.bottom - row.top, "and is as high");
		// Each by its folder and, as they share it, its number; Pi's whole name is still there.
		const names = () =>
			browser.evaluate<{ short: string | null; whole: string }[]>(
				`[...document.querySelectorAll('[data-terminals-item] [class*="_pane_rowLabel"]')].map((label) => ({ short: label.dataset.studioShort ?? null, whole: label.textContent }))`,
			);
		for (const { short, whole } of await names()) assert.equal(short ?? undefined, folderIn(whole));
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it("draws the ground of both starts down to the pane's edge", { skip: BROWSER_SKIP }, async () => {
	for (const viewport of [DESKTOP, PHONE]) {
		const { page } = await open(viewport);
		const { browser } = page;
		/** How far the aurora ends above the edge, and where the question over the field stands. */
		const start = async (at: string) => {
			await browser.wait(`document.querySelector('${at} [data-coding-start-composer] h2') !== null`);
			await new Promise((done) => setTimeout(done, 600));
			return browser.evaluate<{ short: number; question: number; drawn: string }>(`(() => {
				const box = document.querySelector('${at}').getBoundingClientRect();
				const drawn = getComputedStyle(document.querySelector('${at}'), "::after");
				const inside = document.querySelector("[data-coding-app] > main").getBoundingClientRect();
				// A desktop's pane keeps the gap round it, and its hairline.
				const edge = inside.bottom - ${viewport === DESKTOP ? 9 : 0};
				return {
					short: Math.round(edge - (box.bottom - Number.parseFloat(drawn.bottom))),
					question: Math.round(document.querySelector('${at} h2').getBoundingClientRect().top),
					drawn: drawn.backgroundImage,
				};
			})()`);
		};
		const list = async () => {
			if (viewport !== PHONE) return;
			await browser.click("[data-coding-rail-open]");
			await new Promise((done) => setTimeout(done, 700));
		};
		try {
			await list();
			await browser.click("[data-coding-new]");
			const fresh = await start("[data-coding-start]");
			await list();
			// The project by its name, as a person goes there.
			await browser.evaluate(
				`[...document.querySelectorAll("[data-studio-rail] [data-coding-row]")].find((row) => row.textContent.includes("shop")).click()`,
			);
			const project = await start("[data-coding-project]");
			for (const { drawn, short } of [fresh, project]) {
				assert.match(drawn, /aurora/);
				assert.equal(short, 0, "it ends on the pane's edge");
			}
			assert.equal(project.question, fresh.question, "the question stands in one place on both");
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	}
});

it("shows its icons against what they stand on", { skip: BROWSER_SKIP }, async () => {
	const { page } = await open(PHONE);
	const { browser } = page;
	/** How far an icon's colour is from the fill under it, as WCAG counts it. */
	const contrast = (icon: string, on: string, part: string | null) =>
		browser.evaluate<number>(`(() => {
			const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
			const light = (color) => {
				canvas.fillStyle = color;
				canvas.fillRect(0, 0, 1, 1);
				const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((each) => {
					const part = each / 255;
					return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
				});
				return 0.2126 * r + 0.7152 * g + 0.0722 * b;
			};
			const ink = light(getComputedStyle(document.querySelector(${JSON.stringify(icon)})).color);
			const fill = light(getComputedStyle(document.querySelector(${JSON.stringify(on)}), ${JSON.stringify(part)}).backgroundColor);
			return (Math.max(ink, fill) + 0.05) / (Math.min(ink, fill) + 0.05);
		})()`);
	try {
		await browser.type(FIELD, "Hello");
		await browser.wait(`document.querySelector("[data-composer-send]:not([data-disabled], :disabled)") !== null`);
		for (const scheme of ["light", "dark"]) {
			await browser.evaluate(`document.documentElement.dataset.colorScheme = "${scheme}"`);
			await new Promise((done) => setTimeout(done, 400));
			const send = await contrast("[data-composer-send] svg", "[data-composer-send]", "::before");
			assert.ok(send >= 7, `Send, ${scheme}: ${send.toFixed(1)} to 1`);
			const list = await contrast("[data-coding-rail-open]", "[data-frame]", null);
			assert.ok(list >= 4.5, `the way to the list, ${scheme}: ${list.toFixed(1)} to 1`);
		}
		// The way to the list is drawn over Pi's icon, on the button Pi names.
		assert.equal(
			await browser.evaluate(
				`getComputedStyle(document.querySelector("[data-coding-rail-open]"), "::after").inlineSize`,
			),
			"22px",
		);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it("moves what lies over the page as it comes and goes", { skip: BROWSER_SKIP }, async () => {
	for (const viewport of [PHONE, DESKTOP]) {
		const { page } = await open(viewport);
		const { browser } = page;
		// Every movement of a sheet or dialog as it starts: which, and whether it was on its way in or out.
		await browser.evaluate(`(() => {
			window.moves = [];
			const animate = Element.prototype.animate;
			Element.prototype.animate = function (frames, options) {
				if (/(drawer|modal|search-dialog)-module_popup/.test(this.className))
					window.moves.push(this.closest("[data-studio-leaving]") === null ? "in" : "out");
				return animate.call(this, frames, options);
			};
		})()`);
		const moves = async (act: () => Promise<unknown>) => {
			await browser.evaluate("(window.moves = []).length");
			await act();
			await new Promise((done) => setTimeout(done, 900));
			const left = await browser.evaluate<number>(`document.querySelectorAll("[data-studio-leaving]").length`);
			assert.equal(left, 0, "nothing of it stays");
			return browser.evaluate<string[]>("window.moves");
		};
		try {
			if (viewport === PHONE) {
				assert.deepEqual(await moves(() => browser.click("[data-studio-title]")), ["in"]);
				assert.deepEqual(await moves(() => browser.back()), ["out"]);
				// From within the sidebar's own layer; that one moves by itself.
				assert.deepEqual(await moves(() => browser.click("[data-coding-rail-open]")), []);
				assert.deepEqual(await moves(() => browser.click("[data-coding-more]")), ["in"]);
				assert.deepEqual(await moves(() => browser.back()), ["out"]);
			} else {
				assert.deepEqual(await moves(() => browser.click("[data-account]")), ["in"]);
				assert.deepEqual(await moves(() => browser.back()), ["out"]);
			}
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	}
});

it("finds the parts of Pi's it names by class", { skip: BROWSER_SKIP }, async () => {
	const { page, made } = await open(DESKTOP);
	const { browser } = page;
	const style = (selector: string, name: string) =>
		browser.evaluate<string>(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).${name}`);
	const has = async (...selectors: string[]) => {
		for (const selector of selectors)
			assert.equal(
				await browser.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`),
				true,
				selector,
			);
	};
	try {
		await has(
			'[class*="_rail_line"]',
			'[class*="message-module_bubble"]',
			'[class*="composer-module_inputGroup"]',
			'[class*="button-module_root"]',
			"[data-pane-body]",
			"[data-pane-element]",
			"[data-coding-session-time]",
		);
		assert.equal(await style("[data-pane-body]", "borderTopLeftRadius"), "14px");
		assert.notEqual(
			await style("[data-frame]", "backgroundColor"),
			await style("[data-pane-body]", "backgroundColor"),
			"a pane stands off the ground",
		);
		// The lifted card lies under the row in use.
		const [row, lifted] = [
			await browser.box(`[data-coding-row="${made.asks}"]`),
			await browser.box("[data-studio-rail] > span"),
		];
		assert.ok(Math.abs(row.y + row.height / 2 - (lifted.y + lifted.height / 2)) < 2);

		await browser.click("[data-coding-new]");
		await browser.wait(`document.querySelector("[data-coding-start]") !== null`);
		await has('[class*="_coding_belowTitleRow"]', '[class*="_coding_titleRow"]', "[data-coding-start-composer] h2");
		assert.match(
			await browser.evaluate<string>(
				`getComputedStyle(document.querySelector("[data-coding-start]"), "::after").backgroundImage`,
			),
			/aurora/,
		);
		const shop = await browser.evaluate<string>(
			`[...document.querySelectorAll("[data-studio-rail] [data-coding-row]")].find((row) => row.textContent.includes("shop")).dataset.codingRow`,
		);
		await page.open(`/at/w/${shop}/-/~settings?app=${CodingApp}`);
		await browser.wait(`document.querySelector("ul[class*='_rows_list'] [class*='_rows_row']") !== null`);
		await has('[class*="_coding_inset"]', '[class*="_rows_heading"]');
		await browser.colorScheme("dark");
		await browser.wait(`getComputedStyle(document.body).backgroundColor === "rgb(11, 11, 12)"`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});
