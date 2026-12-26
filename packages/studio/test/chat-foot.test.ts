// A phone's chat: one row at its foot at rest, the message box at the first press, which stays as it is with words in it, and the line
// under the box for whoever turns it on. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// STUDIO_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { join } from "node:path";
import { BROWSER_SKIP, DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { chat } from "./chat-foot-world.ts";
import { showLine } from "./pi.ts";
import { together } from "./together.ts";

const { it, run } = together("A chat's foot on a phone", 3);

const WRITE = "[data-studio-write]";
const TEXT = "[data-main-foot] [data-message]";
const MIC = "[data-tung-dictate]";
const NAME = "button[data-studio-title]";
const state = (is: string) => `document.querySelector('[data-studio-chat="${is}"]') !== null`;
const seen = (selector: string) => `document.querySelector(${JSON.stringify(selector)})?.checkVisibility() === true`;
/** The same of any of them: a phone's sidebar is a dialog too, out at its side. */
const anySeen = (selector: string) =>
	`[...document.querySelectorAll(${JSON.stringify(selector)})].some((each) => each.checkVisibility() && each.getBoundingClientRect().left >= 0)`;
const focused = `document.activeElement === document.querySelector(${JSON.stringify(TEXT)})`;
const box = (selector: string) =>
	`document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().toJSON()`;
/** How high and wide `selector` answers a finger round its middle. */
const reach = (selector: string) => `(() => {
	const control = document.querySelector(${JSON.stringify(selector)});
	const { left, top, width, height } = control.getBoundingClientRect();
	const [x, y] = [left + width / 2, top + height / 2];
	const at = (dx, dy) => control.contains(document.elementFromPoint(x + dx, y + dy));
	const all = [...Array(43)].map((_, by) => by - 21);
	return all.every((by) => at(0, by)) && all.every((by) => at(by, 0));
})()`;
/** The end of the chat: how far below it goes on, and where its last words end. */
const END = `(() => {
	const words = [...document.querySelectorAll("[data-transcript-answer] p")].at(-1);
	let list = words;
	while (getComputedStyle(list).overflowY !== "auto") list = list.parentElement;
	return {
		left: Math.round(list.scrollHeight - list.clientHeight - Math.abs(list.scrollTop)),
		words: words.getBoundingClientRect().bottom,
		list: list.getBoundingClientRect().bottom,
	};
})()`;
type End = { readonly left: number; readonly words: number; readonly list: number };
type Rect = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
type Browser = Awaited<ReturnType<typeof chat>>["browser"];

/** Once all of the chat stands where it goes: no keyboard comes here, which is waited for a second. */
const STILL = `document.documentElement.dataset.studioKeyboard === undefined && document.getAnimations().every((each) => each.id !== "studio-smooth" || each.playState !== "running")`;
const back = (browser: Browser) => browser.evaluate("history.back()");
const shoot = async (browser: Browser, name: string) => {
	const folder = process.env.STUDIO_SHOTS;
	if (folder === undefined) return;
	for (const scheme of ["dark", "light"] as const) {
		await browser.colorScheme(scheme);
		await new Promise((next) => setTimeout(next, 400));
		await browser.screenshot(join(folder, `chat-foot-${name}-${scheme}.png`));
	}
};
/** Puts a finger on the chat and takes it up by `by`. */
const swipe = async (browser: Browser, by: number) => {
	const touch = (type: string, y?: number) =>
		browser.call("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: 200, y }] });
	await touch("touchStart", 400);
	for (let step = 1; step <= 5; step++) await touch("touchMove", 400 - (by * step) / 5);
	await touch("touchEnd");
};

it("is one row at rest, and the whole box at the first press", { skip: BROWSER_SKIP }, async () => {
	const { browser, close } = await chat();
	try {
		await browser.wait(state("rest"));
		for (const width of [320, 430, 390]) {
			await browser.size({ ...PHONE, width });
			await browser.wait(`innerWidth === ${width} && ${END}.left === 0`);
			const [pill, replies, end] = [
				await browser.evaluate<Rect>(box("[data-composer-field]")),
				await browser.evaluate<Rect>(box("[data-tung-replies]")),
				await browser.evaluate<End>(END),
			];
			assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
			assert.ok(Math.abs(pill.top + pill.bottom - replies.top - replies.bottom) <= 1, "one line");
			assert.ok(replies.right <= pill.left && pill.right <= width - 12 + 1);
			// The chat goes on to the bottom under it, and its last words end above it.
			assert.ok(end.list >= pill.bottom, `the chat ends at ${end.list}`);
			assert.ok(end.words <= pill.top, `the last words end at ${end.words}, the row begins at ${pill.top}`);
			await shoot(browser, `rest-${width}`);
		}
		for (const [button, name] of [
			[WRITE, "Write a message"],
			[MIC, "Dictate"],
		] as const) {
			assert.equal(await browser.evaluate(`document.querySelector("${button}").ariaLabel`), name);
			assert.equal(await browser.evaluate(reach(button)), true, name);
		}
		const [write, mic] = [await browser.evaluate<Rect>(box(WRITE)), await browser.evaluate<Rect>(box(MIC))];
		assert.ok(mic.left >= write.right, "the microphone is the outermost");

		// An iPhone raises its keyboard only for what has the focus as the press ends.
		assert.equal(
			await browser.evaluate(`(() => { document.querySelector("${WRITE}").click(); return ${focused}; })()`),
			true,
		);
		await browser.wait(`${state("open")} && ${seen("[data-composer-attach]")} && ${END}.left === 0`);
		assert.equal(await browser.evaluate(seen("[data-composer-footer]")), false, "the line stays away");
		assert.equal(await browser.evaluate(seen(WRITE)), false);
		await shoot(browser, "open");
		await back(browser);
		await browser.wait(`${state("rest")} && !(${focused}) && ${END}.left === 0`);

		// A sheet over it is no leaving: its own way back comes first.
		await browser.click(WRITE);
		await browser.wait(`${state("open")} && ${focused}`);
		await browser.click(NAME);
		await browser.wait(seen('[data-studio-act="more"]'));
		await new Promise((next) => setTimeout(next, 400));
		assert.equal(await browser.evaluate(seen('[data-studio-act="more"]')), true);
		await back(browser);
		await browser.wait(`!${seen('[data-studio-act="more"]')}`);
		assert.equal(await browser.evaluate(state("rest")), true);

		// Left empty it goes: by a press in the chat, by scrolling, by the keyboard put down.
		await browser.click(WRITE);
		await browser.wait(state("open"));
		await browser.click("[data-transcript-answer] li");
		await browser.wait(state("rest"));
		await browser.click(WRITE);
		await browser.wait(state("open"));
		await swipe(browser, -60);
		await browser.wait(state("rest"));
		await browser.click(WRITE);
		await browser.wait(state("open"));
		await browser.evaluate(`document.activeElement.blur()`);
		await browser.wait(state("rest"));
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

it("goes up and down with the keyboard, each part one way", { skip: BROWSER_SKIP }, async () => {
	const { browser, close } = await chat();
	/** Where the last words, the box's foot and the bar at the page's stand, frame by frame, as `act` is done. */
	const film = (act: string) =>
		browser.evaluate<{ words: number; foot: number; bar: number }[]>(`new Promise((done) => {
			const seen = [], from = performance.now();
			const at = (one) => one.getBoundingClientRect();
			const words = [...document.querySelectorAll("[data-transcript-answer] p")].at(-1);
			const look = () => {
				seen.push({ words: at(words).bottom, foot: at(document.querySelector("[data-composer-field]")).bottom, bar: at(document.querySelector("[data-studio-dock]")).top });
				if (performance.now() - from < 900) requestAnimationFrame(look);
				else done(seen);
			};
			look();
			${act};
			look();
		})`);
	const goes = (all: readonly number[], up: boolean) =>
		all.every((each, n) => n === 0 || (up ? each <= all[n - 1]! + 1 : each >= all[n - 1]! - 1));
	const covers = (by: number) => `Object.defineProperties(visualViewport, {
		height: { configurable: true, get: () => innerHeight - ${by} }, offsetTop: { configurable: true, get: () => ${by} },
	}); visualViewport.dispatchEvent(new Event("resize"))`;
	try {
		await browser.wait(`${state("rest")} && ${END}.left === 0`);
		const opens = await film(`document.querySelector("${WRITE}").click(); setTimeout(() => { ${covers(380)} }, 300)`);
		assert.ok(
			goes(
				opens.map(({ words }) => words),
				true,
			),
			"the words go up",
		);
		assert.ok(
			goes(
				opens.map(({ foot }) => foot),
				false,
			),
			"the box goes to the page's foot",
		);
		assert.ok(opens[0]!.words - opens.at(-1)!.words > 20);
		const closes = await film(`document.activeElement.blur(); setTimeout(() => { ${covers(0)} }, 250)`);
		assert.ok(
			goes(
				closes.map(({ words }) => words),
				false,
			),
			"the words come down",
		);
		assert.ok(
			goes(
				closes.map(({ foot }) => foot),
				true,
			),
			"the row comes up with the bar",
		);
		assert.equal(Math.round(closes.at(-1)!.words), Math.round(opens[0]!.words));
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

it("stays whole with words in it, and is a pill again once they are sent", { skip: BROWSER_SKIP }, async () => {
	const { browser, close } = await chat();
	try {
		await browser.click(WRITE);
		await browser.type(TEXT, "Every two hours is enough for me, and please tell me on Telegram as well");
		await swipe(browser, -60);
		assert.equal(await browser.evaluate(state("open")), true, "one reads on while writing");
		await browser.wait(STILL);
		const high = async () => {
			const { top, bottom } = await browser.evaluate<Rect>(box("[data-composer-field]"));
			return bottom - top;
		};
		const whole = await high();
		// Left by a press in the chat, by Back and by a reload: only the cursor goes.
		await browser.click("[data-transcript-answer] li");
		await browser.wait(`!(${focused})`);
		await browser.click(TEXT);
		await browser.wait(focused);
		await back(browser);
		await browser.wait(`!(${focused}) && ${STILL}`);
		assert.equal(await browser.evaluate(state("open")), true);
		assert.equal(await high(), whole);
		await shoot(browser, "words");
		await browser.evaluate("location.reload()");
		await browser.wait(`${state("open")} && ${seen("[data-composer-send]")} && ${END}.left === 0`);
		assert.equal(await high(), whole);
		assert.ok(
			(await browser.evaluate<End>(END)).words <= (await browser.evaluate<Rect>(box("[data-composer-field]"))).top,
		);
		await browser.click(TEXT);
		await browser.wait(`${state("open")} && ${focused}`);
		await browser.wait(STILL);
		await browser.click("[data-composer-send]");
		await browser.wait(`${state("rest")} && ${seen("[data-composer-stop]")}`);
		await browser.wait(STILL);
		assert.equal(await browser.evaluate(reach("[data-composer-stop]")), true);
		await shoot(browser, "work");
		await browser.click("[data-composer-stop]");
		await browser.wait(`!${seen("[data-composer-stop]")}`);

		// Spoken, in the same row; Stop opens the box with the words, and no keyboard.
		await browser.click(MIC);
		await browser.wait(seen('[data-tung-dictating="recording"]'));
		const row = await browser.evaluate<Rect>(box("[data-composer-field]"));
		assert.deepEqual([row.left, row.right], [12, 378]);
		await shoot(browser, "recording");
		await browser.click('[data-tung-dictation="use"]');
		await browser.wait(`${state("open")} && document.querySelector("${TEXT}").textContent.includes("two hours")`);
		assert.equal(await browser.evaluate(focused), false);
		await browser.wait(STILL);
		await browser.click("[data-composer-send]");
		await browser.wait(state("rest"));
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

it("opens with a quote, a reply held and a file", { skip: BROWSER_SKIP }, async () => {
	const { browser, close } = await chat();
	const empty = async () => {
		await browser.click(TEXT);
		await browser.evaluate(`document.execCommand("selectAll")`);
		await browser.evaluate(`document.execCommand("delete")`);
		await back(browser);
		await browser.wait(state("rest"));
	};
	try {
		const { left, top } = await browser.evaluate<Rect>(box("[data-tung-reply]"));
		const touch = (type: string) =>
			browser.call("Input.dispatchTouchEvent", {
				type,
				touchPoints: type === "touchEnd" ? [] : [{ x: left + 40, y: top + 18 }],
			});
		await touch("touchStart");
		await browser.wait(state("open"));
		await touch("touchEnd");
		await browser.wait(`${focused} && document.querySelector("${TEXT}").textContent.includes("once each order")`);
		await empty();
		await browser.click("[data-transcript-answer] li");
		await browser.wait(`document.querySelector("[data-transcript-quote]") !== null`);
		await browser.evaluate(`[...document.querySelectorAll("[data-transcript-quote]")].at(-1).click()`);
		await browser.wait(`${state("open")} && ${focused}`);
		await empty();
		await browser.evaluate(`(() => {
			const files = new DataTransfer();
			files.items.add(new File(["one"], "log.txt", { type: "text/plain" }));
			document.querySelector("[data-attach-drop]").dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: files }));
		})()`);
		await browser.wait(`${state("open")} && document.querySelector("${TEXT}").textContent.includes("log.txt")`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

/** What the line under the box has, and what a press on each opens. */
const LINE = [
	["[data-providers-model-trigger]", "[data-providers-search]"],
	["[data-providers-thinking]", "[role=option]"],
	["[data-tung-worktree]", "[role=dialog]"],
	["[data-sessions-location]", "[role=dialog]"],
	['[data-figure="context"]', '[data-figure-detail="context"]'],
	['[data-figure="cost"]', '[data-figure-detail="cost"]'],
] as const;

it("has the line back for whoever wants it, and all of it to press", { skip: BROWSER_SKIP }, async () => {
	const { browser, close, page, session } = await chat();
	const model = LINE[0][0];
	try {
		assert.equal(await browser.evaluate(seen(model)), false);
		await showLine(page);
		await browser.wait(`${state("rest")} && ${seen(model)}`);
		for (const [control, opens] of LINE) {
			await browser.click(control);
			await browser.wait(anySeen(opens));
			await new Promise((next) => setTimeout(next, 300));
			await back(browser);
			await browser.wait(`!${anySeen(opens)} && ${state("rest")}`);
			assert.ok((await browser.evaluate<string>("location.pathname")).includes(session), `Back from ${control}`);
		}
		await browser.evaluate("location.reload()");
		await browser.wait(`${state("rest")} && ${seen(model)}`);
		await shoot(browser, "line");
		await browser.click(WRITE);
		await browser.wait(`${state("open")} && ${seen('[data-figure="cost"]')}`);
		await back(browser);
		await browser.wait(state("rest"));
		await showLine(page, false);
		await browser.wait(`${state("rest")} && !${seen(model)}`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

it("shows what waits beside the box, and all of it at a press", { skip: BROWSER_SKIP }, async () => {
	const { browser, close } = await chat();
	const queue = async (text: string) => {
		await browser.click(WRITE);
		await browser.type(TEXT, text);
		await browser.evaluate(
			`document.querySelector("${TEXT}").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", altKey: true, bubbles: true, cancelable: true }))`,
		);
		await browser.wait(
			`document.querySelector("[data-queue-waiting]")?.textContent.includes(${JSON.stringify(text)})`,
		);
		await back(browser);
		await browser.wait(state("rest"));
	};
	try {
		await browser.click("[data-tung-reply]");
		await browser.wait(seen("[data-composer-stop]"));
		await queue("Tell me on Telegram too");
		await queue("Then look at last night's log");
		await browser.wait(STILL);
		const [waits, pill] = [
			await browser.evaluate<Rect>(box("[data-queue-waiting]")),
			await browser.evaluate<Rect>(box("[data-composer-field]")),
		];
		assert.ok(waits.right <= pill.left && waits.bottom <= pill.bottom && waits.top >= pill.top - 1);
		await shoot(browser, "waits");
		await browser.click("[data-queue-waiting]");
		await browser.wait(`${state("open")} && ${seen("[data-queue-waits]:last-child [data-queue-take-back]")}`);
		await back(browser);
		await browser.wait(state("rest"));
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

it("has the keyboard alone where nothing else is on", { skip: BROWSER_SKIP }, async () => {
	const { browser, close } = await chat({ beside: [] });
	try {
		await browser.wait(`${state("rest")} && ${END}.left === 0`);
		assert.equal(await browser.evaluate(reach(WRITE)), true);
		assert.ok((await browser.evaluate<End>(END)).words <= (await browser.evaluate<Rect>(box(WRITE))).top);
		await shoot(browser, "alone");
		// Turned, a phone is as wide as a small desktop, and has Pi's own box.
		await browser.size({ width: 844, height: 390, phone: true });
		await browser.wait(`document.querySelector("[data-studio-chat]") === null && ${seen("[data-composer-attach]")}`);
		await browser.size(PHONE);
		await browser.wait(state("rest"));
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

it("leaves the box as it is under a mouse, however narrow the window", { skip: BROWSER_SKIP }, async () => {
	const { browser, close } = await chat({ viewport: DESKTOP });
	try {
		for (const width of [1280, 500]) {
			await browser.size({ ...DESKTOP, width });
			await browser.wait(`innerWidth === ${width} && ${seen("[data-composer-attach]")}`);
			assert.equal(await browser.evaluate(`document.querySelector("[data-studio-chat]")`), null);
			assert.equal(await browser.evaluate(seen("[data-providers-model-trigger]")), true);
			assert.equal(await browser.evaluate(seen(WRITE)), false);
		}
	} finally {
		await close();
	}
});

run();
