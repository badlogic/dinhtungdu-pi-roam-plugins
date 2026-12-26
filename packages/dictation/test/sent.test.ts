// Send while a person speaks: what they said is sent from the server, whatever becomes of the page. Pi's own server and
// chat, a microphone and ears of the test's own (`ears.ts`). Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// DICTATION_SHOTS=<folder> keeps pictures, DICTATION_BESIDE=studio,replies runs it with other plugins on.
import assert from "node:assert/strict";
import { it } from "node:test";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { PATH } from "../route.ts";
import { installed, says } from "./ears.ts";

const { BROWSER_SKIP, callAnswer, DESKTOP, PHONE } = await import("@earendil-works/pi-roam/v1/testing");
const { FIELD, MIC, open, SEND, there, USE } = await import("./pretended.ts");

const options = { skip: BROWSER_SKIP, timeout: 45_000 };
const PI_SEND = "[data-composer-send]";
const LINE = '[data-tung-dictated="sending"]';
const BACK = '[data-tung-dictated="back"]';
const words = `document.querySelector(${JSON.stringify(FIELD)}).textContent.replace(/\\u200b|\\ufeff/g, "")`;
const lines = `document.querySelectorAll('${LINE}').length`;
const chat = (text: string) =>
	`document.querySelector("[data-transcript]")?.innerText.includes(${JSON.stringify(text)}) === true`;
const heard = (seconds: number) =>
	`(() => { const [m, s] = (document.querySelector("[data-tung-dictating=recording] > span")?.textContent ?? "0:0").split(":"); return m * 60 + +s >= ${seconds}; })()`;
const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));
const ears = { ears: true, script: ["Fine.", "Fine.", "Fine.", "Fine."] };
const BESIDE = (process.env.DICTATION_BESIDE?.split(",") ?? []).filter((name) => name !== "");
type Told = { readonly text: string };
/** Until the server has `count` of a person's messages. */
async function until<T extends Told>(read: () => Promise<readonly T[]>, count: number): Promise<readonly T[]> {
	for (;;) {
		const told = await read();
		if (told.length >= count) return told;
		await rest(100);
	}
}

for (const [device, viewport] of [
	["phone", PHONE],
	["desktop", DESKTOP],
] as const)
	it(`sends what is said with one press, on a ${device}`, options, async (t) => {
		await says();
		const { browser, close, shoot, told, write } = await open(viewport, t.signal, BESIDE, ears);
		try {
			await write();
			await browser.type(FIELD, "Please:");
			const own = await browser.box(PI_SEND);
			await browser.click(MIC);
			await browser.wait(heard(2));
			// Send stands where it always does, Stop beside it, each with a thumb's room.
			const send = await browser.box(SEND);
			const stop = await browser.box(USE);
			for (const side of ["x", "y", "width", "height"] as const)
				assert.ok(Math.abs(send[side] - own[side]) < 1, `${side}: ${send[side]}, Send's ${own[side]}`);
			const time = await browser.box("[data-tung-dictating=recording] > span");
			assert.equal(send.x - stop.x - stop.width, 8, "a pair");
			assert.equal(stop.x - time.x - time.width, 8, "as near to the clock");
			assert.equal(stop.y + stop.height / 2, send.y + send.height / 2);
			await shoot(`${device}-recording`);

			// Gone from the field at once, which is free; a quiet line stands for it in the chat.
			if (device === "desktop") await browser.enter();
			else await browser.click(SEND);
			await browser.wait(`${there(LINE)} && ${words} === "" && ${there(MIC)}`);
			await browser.type(FIELD, "Meanwhile");
			await shoot(`${device}-sending`);
			const line = await browser.box(LINE);
			assert.ok(line.y + line.height <= (await browser.box("[data-composer-field]")).y);
			assert.equal((await told()).length, 0);
			await says("Rename the button.");
			await browser.wait(`${chat("Please: Rename the button.")} && ${chat("Fine.")} && ${lines} === 0`);
			assert.equal(await browser.evaluate(words), "Meanwhile");
			await shoot(`${device}-sent`);
			const [message, ...more] = await told();
			assert.deepEqual([message?.text, message?.by.kind, more.length], ["Please: Rename the button.", "person", 0]);
			assert.deepEqual(browser.errors, []);
		} finally {
			await close();
		}
	});

it("sends it though the page is closed right after the press", options, async (t) => {
	await says();
	const { browser, close, told } = await open(PHONE, t.signal, BESIDE, ears);
	try {
		await browser.click(MIC);
		await browser.wait(heard(1));
		await browser.click(SEND);
		const since = Date.now();
		await browser.wait(there('[data-tung-dictation="unsend"]'));
		t.diagnostic(`the server had it after ${Date.now() - since} ms`);
		const { targetInfo } = (await browser.call("Target.getTargetInfo")) as { targetInfo: { targetId: string } };
		await browser.call("Target.closeTarget", { targetId: targetInfo.targetId }).catch(() => {});
		await rest(300);
		await says("Rename the button.");
		assert.deepEqual(
			(await until(told, 1)).map(({ text }) => text),
			["Rename the button."],
		);
	} finally {
		await close();
	}
});

it("keeps two in order, into work under way, and a second tap stops nothing", options, async (t) => {
	await says();
	const script = [callAnswer("bash", { command: "sleep 6" }), "Fine.", "Fine."];
	const { browser, close, told, shoot, write } = await open(PHONE, t.signal, BESIDE, { ears: true, script });
	try {
		await write();
		await browser.type(FIELD, "Begin");
		await browser.click(PI_SEND);
		await browser.wait(there("[data-composer-stop]"));
		for (const _ of [1, 2]) {
			await browser.click(MIC);
			await browser.wait(heard(1));
			const { x, y, width, height } = await browser.box(SEND);
			for (const type of ["mousePressed", "mouseReleased", "mousePressed", "mouseReleased"])
				await browser.call("Input.dispatchMouseEvent", {
					type,
					x: x + width / 2,
					y: y + height / 2,
					button: "left",
					clickCount: 1,
				});
			await browser.wait(there(MIC));
		}
		await browser.wait(`${lines} === 2`);
		await shoot("phone-two");
		await says("One.", "Two.");
		const all = await until(told, 3);
		assert.deepEqual(
			all.map(({ text }) => text),
			["Begin", "One.", "Two."],
		);
		await browser.wait(`${chat("Two.")} && ${lines} === 0`);
	} finally {
		await close();
	}
});

it("brings it back with why, and what was typed, and sends nothing", options, async (t) => {
	await says("");
	const { browser, close, told, shoot, until: at, write } = await open(PHONE, t.signal, BESIDE, ears);
	const say = async (typed: string) => {
		if (typed !== "") {
			await write();
			await browser.type(FIELD, typed);
		}
		await browser.click(MIC);
		await browser.wait(heard(1));
		await browser.click(SEND);
	};
	const back = (text: string) =>
		`document.querySelector('${BACK}')?.textContent.includes(${JSON.stringify(text)}) === true`;
	try {
		await say("Hello");
		await browser.wait(back("nothing was heard"));
		await browser.wait(`${words} === "Hello"`);
		await at("left");
		await shoot("phone-silence");
		await browser.click('[data-tung-dictation="discard"]');
		await browser.wait(there(MIC));
		assert.equal(await browser.evaluate(there(BACK)), false);

		// Taken back while it is written down: all of it is here again, and nothing is said of why.
		await says();
		await say(" there");
		await browser.wait(there('[data-tung-dictation="unsend"]'));
		await browser.click('[data-tung-dictation="unsend"]');
		await at("left");
		await browser.wait(`${words} === "Hello there"`);
		await says("Rename the button.");
		await browser.click(USE);
		await browser.wait(`${words} === "Hello there Rename the button."`);

		// The model is taken away; once it is back, Add has the words.
		await browser.click(MIC);
		await browser.wait(heard(1));
		await installed(false);
		await browser.click(SEND);
		await browser.wait(back("Cohere Transcribe isn't installed where Pi runs"));
		await browser.wait(`${words} === "Hello there Rename the button."`);
		await shoot("phone-missing");
		await installed(true);
		await browser.click(USE);
		await browser.wait(`${words} === "Hello there Rename the button. Rename the button."`);
		assert.equal(await browser.evaluate(there(BACK)), false);
		assert.equal((await told()).length, 0);
	} finally {
		await installed(true);
		await close();
	}
});

it("adds what is said after what is written, wherever the cursor is, with what is named there", options, async (t) => {
	await says("the button in");
	const { browser, close, told, go } = await open(DESKTOP, t.signal, BESIDE, ears);
	const key = async (key: string, code: number) => {
		for (const type of ["rawKeyDown", "keyUp"])
			await browser.call("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code });
	};
	try {
		await browser.type(FIELD, "Rename @Anoth");
		await browser.wait(`document.querySelector("[role=option]")?.textContent.includes("Another") === true`);
		await key("Enter", 13);
		await browser.wait(
			there(`${FIELD} [data-chip-kind], ${FIELD} [data-mention-copy], ${FIELD} [contenteditable=false]`),
		);
		await browser.call("Input.insertText", { text: "please" });
		// The cursor is left at the very start, as after a tap there or in a draft that is come back to.
		const first = () =>
			browser.evaluate(`getSelection().collapse(document.querySelector(${JSON.stringify(FIELD)}), 0)`);
		await first();
		await browser.click(MIC);
		await browser.wait(heard(1));
		await browser.click(USE);
		await browser.wait(`${words}.endsWith("please the button in")`);
		await first();
		await browser.click(MIC);
		await browser.wait(heard(1));
		await browser.click(SEND);
		// Gone to another session at once, it is sent all the same.
		await browser.wait(there(LINE));
		await go(1);
		const [message] = await until(told, 1);
		assert.deepEqual(
			message?.mentions.map(({ label }) => label),
			["Another"],
		);
		assert.match(message?.text ?? "", /^Rename @Another please the button in the button in$/);
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

it("begins a session with it, where none is yet", options, async (t) => {
	await says();
	const { browser, close, page, told, shoot } = await open(PHONE, t.signal, BESIDE, ears);
	try {
		await page.open(`/?app=${CodingApp}`);
		await browser.wait(there(MIC));
		await browser.type(FIELD, "Please:");
		await browser.click(MIC);
		await browser.wait(heard(1));
		await browser.click(SEND);
		await browser.wait(there("[data-tung-dictating=writing]"));
		await shoot("phone-home-writing");
		await says("Rename the button.");
		await browser.wait(`${chat("Please: Rename the button.")} && ${chat("Fine.")}`);
		await shoot("phone-home-sent");
		const session = await browser.evaluate<string>(`location.pathname.match(/[0-9a-f-]{36}(?!.*[0-9a-f-]{36})/)[0]`);
		assert.deepEqual(
			(await told(session as never)).map(({ text }) => text),
			["Please: Rename the button."],
		);
	} finally {
		await close();
	}
});

it("asks to stay while its sound isn't there yet, and keeps what was typed for the next page", options, async (t) => {
	await says("Rename the button.");
	const { browser, close, told, shoot, write } = await open(PHONE, t.signal, BESIDE, ears);
	const network = { latency: 0, downloadThroughput: -1, uploadThroughput: -1 };
	try {
		await write();
		await browser.type(FIELD, "Please:");
		await browser.click(MIC);
		await browser.wait(heard(4));
		await browser.call("Network.enable");
		await browser.call("Network.emulateNetworkConditions", { ...network, offline: true });
		await browser.click(SEND);
		await browser.wait(there('[data-tung-dictated="here"]'));
		await shoot("phone-offline");
		assert.equal(await browser.evaluate(words), "");
		await browser.call("Network.emulateNetworkConditions", { ...network, offline: false });
		assert.deepEqual(
			(await until(told, 1)).map(({ text }) => text),
			["Please: Rename the button."],
		);
		await browser.wait(`!(${there('[data-tung-dictated="here"]')}) && ${lines} === 0`);
		assert.equal((await told()).length, 1);

		// Its last sound never gets there, as the page is thrown away: what was typed is in the next one all the same.
		await write();
		await browser.type(FIELD, "Then:");
		await browser.click(MIC);
		await browser.wait(heard(4));
		await browser.call("Network.setBlockedURLs", { urls: [`*${PATH}/*`] });
		await browser.click(SEND);
		await browser.wait(there('[data-tung-dictated="here"]'));
		await browser.call("Network.setBlockedURLs", { urls: [] });
		await browser.evaluate("window.fetch = () => new Promise(() => {})");
		await browser.call("Page.enable");
		const reloaded = browser.reload();
		// The browser asks first whether to go.
		const answered = async (): Promise<unknown> =>
			browser.call("Page.handleJavaScriptDialog", { accept: true }).catch(() => rest(100).then(answered));
		await Promise.all([answered(), reloaded]);
		await browser.wait(there('[data-tung-dictation="unsend"]'));
		await browser.click('[data-tung-dictation="unsend"]');
		await browser.wait(`${words} === "Then:" && ${there("[data-tung-dictating=left]")}`);
		assert.equal((await told()).length, 1);
	} finally {
		await close();
	}
});
