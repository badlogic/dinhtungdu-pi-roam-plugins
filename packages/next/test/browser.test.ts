// The arrow as a person meets it: beside an answer in Coding, at another plugin's button, and on Home. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; NEXT_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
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
const BOX = "[data-coding-session] [data-message]";
const ANSWER =
	"The cart drawer no longer flickers: the backdrop and the drawer now start in the same frame, and all 41 tests pass. I left the footer as it was. Shall I commit the fix, or do you want to test it on a phone first?";

/** The plugins are strangers to each other: what the arrow points at is found by its words alone. */
async function open(plugins: readonly string[], press: string) {
	const page = await openPage(
		{ plugins: [at("../"), ...plugins, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP, colorScheme: "dark" },
		context,
	);
	const { browser, server } = page;
	await page.open(`/?app=${CodingApp}`);
	await browser.wait(`document.querySelector("[data-coding-rail]") !== null`);
	const root = await browser.evaluate<WorkspaceId>(`document.querySelector("[data-coding-rail]").dataset.codingRail`);
	// The test model answers by how many answers a request holds: a plugin's own request always gets the first text.
	const first = {
		press,
		key: "Shall I commit the fix, or do you want to test it on a phone first?",
		replies: ["Commit the fix", "Test it on a phone first", "Now fix the footer overlap"],
	};
	const script = [JSON.stringify(first), ANSWER, "Committed as 3f2a91c."];
	const provider = await testModelProvider(server, { workspace: root, by: page.as, script }, context);
	const make = (name: string) =>
		server.host.root(async (ctx) => {
			const by = { kind: "person", person: page.as.person } as const;
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const input = { workspace: root, name, input: { model }, by };
			return (await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, input, ctx)).workspace;
		}, context);
	const session = await make("Cart drawer flicker");
	const row = `[...document.querySelectorAll("[data-coding-sidebar] a")].find((a) => a.textContent.includes("Cart drawer flicker"))`;
	await browser.wait(`${row} !== undefined`);
	await browser.evaluate(`${row}.click()`);
	const say = async (text: string) => {
		await browser.type(BOX, text);
		await browser.click("[data-coding-session] [data-composer-send]");
	};
	const shot = async (name: string) => {
		if (process.env.NEXT_SHOTS === undefined) return;
		// The transcript's words fade in, and the pen draws.
		await new Promise((resolve) => setTimeout(resolve, 1_500));
		await browser.screenshot(join(process.env.NEXT_SHOTS, `${name}.png`));
	};
	/** How far the arrow's tip is from the box of what `selector` finds. */
	const away = (element: string) => `(() => {
		const shaft = document.querySelector("[data-tung-next] path");
		const target = ${element}?.getBoundingClientRect();
		if (!shaft || !target) return 1e6;
		const tip = shaft.getPointAtLength(shaft.getTotalLength()).matrixTransform(shaft.getScreenCTM());
		return Math.hypot(Math.max(target.left - tip.x, 0, tip.x - target.right), Math.max(target.top - tip.y, 0, tip.y - target.bottom));
	})()`;
	return { ...page, session, make, say, shot, away };
}

const button = (words: string) =>
	`[...document.querySelectorAll("button")].find((one) => one.textContent.trim() === ${JSON.stringify(words)})`;
const aims = (words: string) =>
	`document.querySelector("[data-tung-next]")?.dataset.tungNext === ${JSON.stringify(words)}`;
const NONE = `document.querySelector("[data-tung-next]") === null`;

it("points from an answer at a suggested reply, and goes once the person does", { skip: BROWSER_SKIP }, async () => {
	const page = await open([at("../../replies/")], "Commit the fix");
	const { browser, say, shot, away } = page;
	try {
		await say("Fix the footer overlap and the cart flicker.");
		await browser.wait(aims("Commit the fix"));
		await say("Go on.");
		await browser.wait(`document.body.textContent.includes("no longer flickers")`);
		await browser.wait(`${aims("Commit the fix")} && document.querySelector("[data-tung-mark]") !== null`);
		await browser.wait(`${away(button("Commit the fix"))} <= 8`);
		await shot("desktop");
		// Drawn once: scrolled up and back, it is the same arrow at the same place, at the same button, in every frame.
		await browser.size({ ...DESKTOP, height: 420 });
		await browser.wait(`${aims("Commit the fix")} && ${away(button("Commit the fix"))} <= 8`);
		const moved = await browser.evaluate<{ scrolled: number; seen: string[] }>(`(async () => {
			const list = document.querySelector("[data-transcript-scroller]");
			const drawn = document.querySelector("[data-tung-next]");
			const seen = new Set();
			const frames = async (count) => {
				for (let one = 0; one < count; one++) {
					await new Promise(requestAnimationFrame);
					const now = document.querySelector("[data-tung-next]");
					const { x, y } = drawn.getBoundingClientRect();
					seen.add([now === drawn, drawn.innerHTML, x, y].join());
				}
			};
			const from = list.scrollTop;
			await frames(2);
			for (let top = from; top > 0; top -= 40) { list.scrollTop = top; await frames(2); }
			list.scrollTop = 0;
			// Long enough for the page to be read again.
			await new Promise((resolve) => setTimeout(resolve, 1500));
			await frames(2);
			const scrolled = from - list.scrollTop;
			list.scrollTop = from;
			await frames(4);
			return { scrolled, seen: [...seen] };
		})()`);
		assert.ok(moved.scrolled > 100, `the answer scrolls (${moved.scrolled}px)`);
		assert.equal(moved.seen.length, 1, moved.seen.join("\n"));
		await browser.size(DESKTOP);
		await browser.wait(`${away(button("Commit the fix"))} <= 8`);
		// It takes no press, and starts in the answer.
		const from = `(() => { const path = document.querySelector("[data-tung-next] path"); const { x, y } = path.getPointAtLength(0); const answer = [...document.querySelectorAll('[data-transcript-answer="final"]')].at(-1).getBoundingClientRect(); return document.elementFromPoint(x, y).closest("[data-tung-next]") === null && y > answer.top; })()`;
		assert.equal(await browser.evaluate(from), true);
		await browser.size(PHONE);
		await browser.reload();
		await browser.wait(`${aims("Commit the fix")} && ${away(button("Commit the fix"))} <= 8`);
		await shot("phone");
		assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
		await browser.size(DESKTOP);
		await browser.wait(`innerWidth > 1000 && ${away(button("Commit the fix"))} <= 8`);
		// Away while a file is dragged over the conversation, and back once it is gone.
		const drag = (type: string) =>
			browser.evaluate(`(() => {
				const files = new DataTransfer();
				files.items.add(new File(["x"], "plan.txt", { type: "text/plain" }));
				document.querySelector("[data-attach-drop]").dispatchEvent(new DragEvent("${type}", { bubbles: true, cancelable: true, dataTransfer: files }));
			})()`);
		await drag("dragover");
		await browser.wait(`document.querySelector("[data-attach-drop-scrim][data-shown]") !== null && ${NONE}`);
		await drag("dragleave");
		await browser.wait(aims("Commit the fix"));
		await browser.type(BOX, "x");
		await browser.enter();
		await browser.wait(NONE);
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(page.server.errors, []);
	} finally {
		await page.close(context);
	}
});

it("points at any plugin's button, not under a dialog, and on Home at who waits", { skip: BROWSER_SKIP }, async () => {
	const page = await open([], "Open the preview");
	const { browser, say, shot, away, session } = page;
	try {
		await say("Make a preview.");
		await browser.wait(`document.querySelector('[data-transcript-answer="final"]') !== null`);
		// What a request of Pi's asks is the person's to weigh, whatever the model would press.
		await new Promise((resolve) => setTimeout(resolve, 1_500));
		await browser.evaluate(
			`(() => { const card = document.createElement("div"); card.id = "request"; card.dataset.transcriptEntry = "pi.things.request"; card.style.cssText = "position: fixed; right: 120px; top: 400px"; card.innerHTML = "<button>Open the preview</button><button>Not now</button>"; document.querySelector("[data-coding-session]").append(card); })()`,
		);
		await new Promise((resolve) => setTimeout(resolve, 2_000));
		assert.equal(await browser.evaluate(NONE), true);
		await browser.evaluate(`document.getElementById("request").remove()`);
		// A button no plugin here knows of, put on the page as a card's would be, a while after the answer.
		await browser.evaluate(
			`(() => { const one = document.createElement("button"); one.textContent = "Open the preview"; one.style.cssText = "position: fixed; right: 120px; top: 220px; padding: 8px 14px"; document.querySelector("[data-coding-session]").append(one); })()`,
		);
		await browser.wait(`${aims("Open the preview")} && ${away(button("Open the preview"))} <= 8`);
		await shot("other-plugin");
		// What it points at moves, and takes it along unchanged; under a dialog it hides, and comes back as it was.
		const strokes = `[...document.querySelectorAll("[data-tung-next] path")].map((one) => one.getAttribute("d")).join()`;
		const drawn = await browser.evaluate<string>(strokes);
		await browser.evaluate(`${button("Open the preview")}.style.top = "300px"`);
		await browser.wait(
			`document.querySelector("[data-tung-next]")?.style.translate.includes("80px") && ${away(button("Open the preview"))} <= 8`,
		);
		assert.equal(await browser.evaluate(strokes), drawn);
		await browser.evaluate(
			`(() => { const one = document.createElement("div"); one.id = "over"; one.role = "dialog"; one.textContent = "Over it"; document.body.append(one); })()`,
		);
		await browser.wait(NONE);
		await browser.evaluate(`document.getElementById("over").remove()`);
		await browser.wait(aims("Open the preview"));
		assert.equal(await browser.evaluate(strokes), drawn);

		// Seen: nobody waits. An answer that comes in while the person is elsewhere does.
		await page.open(`/?app=${CodingApp}`);
		await browser.wait(`document.querySelector("[data-coding-start-composer]") !== null`);
		await new Promise((resolve) => setTimeout(resolve, 2_000));
		assert.equal(await browser.evaluate(NONE), true);
		await browser.evaluate(`document.querySelector('a[href*="${session}"]').click()`);
		await browser.wait(`document.querySelector(${JSON.stringify(BOX)}) !== null`);
		await browser.type(BOX, "Go on.");
		await browser.evaluate(
			`(() => { document.querySelector("[data-coding-session] [data-composer-send]").click(); history.back(); })()`,
		);
		await browser.wait(`document.querySelector("[data-coding-start-composer]") !== null`);
		await browser.wait(`!(${NONE}) && ${away(`document.querySelector('a[href*="${session}"]')`)} <= 8`);
		await shot("waiting");
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(page.server.errors, []);
	} finally {
		await page.close(context);
	}
});

it("points at who waits on Studio's Home too", { skip: BROWSER_SKIP }, async () => {
	const page = await open([at("../../studio/"), at("../../replies/")], "Commit the fix");
	const { browser, say, shot, away, session } = page;
	try {
		await say("Fix the cart flicker.");
		await browser.wait(aims("Commit the fix"));
		await browser.type(BOX, "Go on.");
		await browser.evaluate(
			`(() => { document.querySelector("[data-coding-session] [data-composer-send]").click(); document.querySelector('a[href="/"], a[href^="/?app=tung.studio"]').click(); })()`,
		);
		await browser.wait(`document.querySelector("[data-studio-home]") !== null`);
		const row = `document.querySelector('[data-studio-home] a[href*="${session}"]')`;
		await browser.wait(`!(${NONE}) && ${away(row)} <= 8`);
		await shot("studio-home");
		await browser.size(PHONE);
		await browser.wait(`innerWidth < 500 && ${away(row)} <= 8`);
		await shot("studio-home-phone");
		await browser.evaluate(`${row}.click()`);
		await browser.wait(aims("Commit the fix"));
		await shot("studio-session-phone");
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});
