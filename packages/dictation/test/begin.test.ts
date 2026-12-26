// "Reply with dictation" at words selected in the chat, as Selection's menu has it: one press quotes them and listens. By
// a finger and with the mouse, up to the message in the chat. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// DICTATION_SHOTS=<folder> keeps pictures, DICTATION_BESIDE=studio runs it with other plugins on.
import assert from "node:assert/strict";
import { it } from "node:test";
import { says } from "./ears.ts";

const { BROWSER_SKIP, DESKTOP, PHONE } = await import("@earendil-works/pi-roam/v1/testing");
const { FIELD, MIC, open, SEND, there, USE } = await import("./pretended.ts");

const options = { skip: BROWSER_SKIP, timeout: 45_000 };
const BESIDE = ["selection", ...(process.env.DICTATION_BESIDE?.split(",") ?? []).filter((name) => name !== "")];
const ANSWER =
	"Everything at the bottom is still there, two presses away:\n\n- **Keyboard:** brings up the message box with everything under it, model, branch, computer, context, cost, attachments and commands.\n- **Session's name:** gets you to the same things.";
const LINE = "**Session's name:** gets you to the same things.";
const QUOTE = `> ${LINE}`;
const DICTATE = '[data-tung-selection-way="dictate"]';
const MENU = '[data-tung-selection][data-placed="true"]';
const DISCARD = '[data-tung-dictation="discard"]';
const UNDO = '[data-tung-dictation="undo"]';
const ON = "[data-tung-dictating=recording] canvas";
/** What stands in the field, its lines without empty ones. */
const LINES = `document.querySelector(${JSON.stringify(FIELD)}).innerText.replace(/\\u200b|\\ufeff/g, "").split("\\n").filter((line) => line.trim() !== "")`;
const written = (...lines: string[]) => `JSON.stringify(${LINES}) === ${JSON.stringify(JSON.stringify(lines))}`;
const heard = (seconds: number) =>
	`(() => { const [m, s] = (document.querySelector("[data-tung-dictating=recording] > span")?.textContent ?? "0:0").split(":"); return m * 60 + +s >= ${seconds}; })()`;
const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function chat(...[viewport, signal, ears = false]: [typeof PHONE, AbortSignal, boolean?]) {
	const opened = await open(viewport, signal, BESIDE, { ears, script: [ANSWER, "Fine."] });
	const { browser } = opened;
	/** Without a press on the field, which a look may keep out of sight until it is needed. */
	const write = async (text: string) => {
		await browser.evaluate(`document.querySelector(${JSON.stringify(FIELD)}).focus()`);
		await browser.call("Input.insertText", { text });
	};
	await write("Where did it go?");
	await browser.click("[data-composer-send]");
	await browser.wait(`document.querySelector("[data-transcript-answer-foot]") !== null`);
	await rest(600);
	return {
		...opened,
		write,
		/** The answer's last point, as a finger's handles or a mouse leave it. */
		select: async () => {
			await browser.evaluate(
				`(() => { const range = document.createRange(); range.selectNodeContents([...document.querySelectorAll("[data-transcript-markdown] li")].at(-1)); getSelection().removeAllRanges(); getSelection().addRange(range); })()`,
			);
			await browser.wait(there(MENU));
		},
		/** A finger's press, which first takes the selection away, as phones do. */
		tap: async (selector: string, ms = 60) => {
			const { x, y, width, height } = await browser.box(selector);
			const touch = (type: string, ...touchPoints: object[]) =>
				browser.call("Input.dispatchTouchEvent", { type, touchPoints });
			await touch("touchStart", { x: x + width / 2, y: y + height / 2 });
			await browser.evaluate("getSelection().removeAllRanges()");
			await rest(ms);
			await touch("touchEnd");
		},
	};
}

for (const [device, viewport] of [
	["phone", PHONE],
	["desktop", DESKTOP],
] as const)
	it(`quotes and listens with one press, and sends both as one message, on a ${device}`, options, async (t) => {
		await says("Bring it back.");
		const { browser, close, select, tap, told, shoot, write } = await chat(viewport, t.signal, true);
		try {
			await write("One thing:");
			await select();
			assert.equal(
				await browser.evaluate(`document.querySelector("[data-tung-selection-way]").getAttribute("aria-label")`),
				"Reply with dictation",
			);
			await shoot(`${device}-reply-menu`);
			// Slower than the menu looks after the selection.
			if (device === "phone") await tap(DICTATE, 450);
			else await browser.click(DICTATE);
			await browser.wait(there(ON));
			assert.equal(await browser.evaluate("window.pretended.pressed"), true, "asked for within the press");
			await browser.wait(`${there("[data-tung-selection]")} === false`);
			assert.equal(await browser.evaluate("getSelection().toString()"), "");
			assert.equal(await browser.evaluate(written("One thing:", QUOTE)), true);
			await browser.wait(heard(1));
			await shoot(`${device}-reply-recording`);
			if (device === "phone") await tap(SEND);
			else await browser.enter();
			await browser.wait(`document.querySelector("[data-transcript]").innerText.includes("Bring it back.")`);
			const all = await told();
			assert.deepEqual(
				all.map(({ text }) => text),
				["Where did it go?", `One thing:\n${QUOTE}\n\nBring it back.`],
			);
			await browser.wait(there(MIC));
			await shoot(`${device}-reply-sent`);
			assert.deepEqual(browser.errors, []);
		} finally {
			await close();
		}
	});

it("drops the quote with what was said, and brings both back", options, async (t) => {
	const { browser, close, pretend, select, tap, until, write } = await chat(PHONE, t.signal);
	try {
		await write("One thing:");
		await select();
		await tap(DICTATE);
		await browser.wait(heard(1));
		// More of it joins what is recorded already.
		await select();
		await tap(DICTATE);
		await browser.wait(written("One thing:", QUOTE, QUOTE));
		assert.equal(await browser.evaluate("window.pretended.streams.length"), 1);
		await browser.click(DISCARD);
		await browser.wait(`${there(UNDO)} && ${written("One thing:")}`);
		await browser.click(UNDO);
		await until("left");
		await browser.wait(written("One thing:", QUOTE, QUOTE));

		// Another begun while that waits: it is there again after.
		await select();
		await tap(DICTATE);
		await browser.wait(heard(1));
		await pretend({ written: { kind: "written", text: "Bring it back." } });
		await browser.click(USE);
		await until("left");
		await browser.wait(written("One thing:", QUOTE, QUOTE, QUOTE, "Bring it back."));
		assert.equal(await browser.evaluate("window.pretended.dropped"), 1);

		// Dropped before a word was said, the quote is brought back alone.
		await browser.click(USE);
		await browser.wait(there(MIC));
		await browser.evaluate(`document.querySelector(${JSON.stringify(FIELD)}).focus()`);
		await browser.evaluate(`document.execCommand("selectAll")`);
		await browser.call("Input.insertText", { text: "Hello" });
		await pretend({ microphone: "never" });
		await select();
		await tap(DICTATE);
		await until("asking");
		await browser.click(DISCARD);
		await browser.wait(`${there(UNDO)} && ${written("Hello")}`);
		await browser.click(UNDO);
		await browser.wait(`${there(MIC)} && !(${there(UNDO)}) && ${written("Hello", QUOTE)}`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

it("shows the end of a long quote, and the words under it", options, async (t) => {
	const { browser, close, pretend, select } = await chat(PHONE, t.signal);
	const last = `(() => { const field = document.querySelector(${JSON.stringify(FIELD)}); const box = field.closest("[data-composer]").getBoundingClientRect(); const all = document.createRange(); all.selectNodeContents(field); const end = [...all.getClientRects()].at(-1); return end.top > box.top && end.bottom < document.querySelector("[data-tung-dictation], [data-tung-dictate]").getBoundingClientRect().top; })()`;
	try {
		// Three times the whole answer: more than the message box shows.
		for (const _ of [1, 2, 3]) {
			await select();
			await browser.evaluate(
				`getSelection().selectAllChildren([...document.querySelectorAll("[data-transcript-markdown]")].at(-1))`,
			);
			await rest(700);
			await browser.click(DICTATE);
			await browser.wait(heard(1));
			await browser.wait(last);
		}
		await pretend({ written: { kind: "written", text: "Bring it back." } });
		await browser.click(USE);
		await browser.wait(`${LINES}.at(-1) === "Bring it back." && ${last}`);
	} finally {
		await close();
	}
});

it("says why it can't listen and keeps the quote, and isn't there without a microphone", options, async (t) => {
	const { browser, close, pretend, select, tap, until, shoot } = await chat(PHONE, t.signal);
	try {
		await pretend({ microphone: "NotAllowedError" });
		await select();
		await tap(DICTATE);
		await until("failed");
		await browser.wait(written(QUOTE));
		await shoot("phone-reply-blocked");
		// Tried again it is the same message.
		await pretend({ microphone: null });
		await browser.click(USE);
		await browser.wait(heard(1));
		await browser.wait(written(QUOTE));
		await browser.click(DISCARD);
		await browser.wait(`${there(UNDO)} && ${written()}`);
		await pretend({ microphone: "NotFoundError" });
		await select();
		await tap(DICTATE);
		await until("failed");
		await browser.click(DISCARD);
		await browser.wait(`${there(MIC)} && ${written(QUOTE)}`);

		await browser.evaluate(`Object.defineProperty(navigator, "mediaDevices", { value: undefined })`);
		await select();
		const ways = `[...document.querySelectorAll("[data-tung-selection-way]")].map((one) => one.dataset.tungSelectionWay)`;
		assert.deepEqual(await browser.evaluate(ways), ["quote", "new-session", "copy", "copy-link"]);
	} finally {
		await close();
	}
});
