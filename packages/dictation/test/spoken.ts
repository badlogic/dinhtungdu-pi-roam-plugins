// Speaking a message as a person does, on a phone and a desktop: press, speak, press, and the words are in the message.
// The connection goes and comes back, the phone takes the microphone and gives it back, the page is left and thrown away.
// Skipped without PI_ROAM_BROWSER_TESTS=1, CHROMIUM_BIN and the README's set-up; DICTATION_SHOTS=<folder> keeps pictures,
// DICTATION_BESIDE=studio,replies runs it with other plugins on.

import assert from "node:assert/strict";
import { readdir, rm, utimes } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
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
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { NO_VOICE, RECORDINGS } from "./speech.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.DICTATION_BESIDE?.split(",") ?? []).filter((name) => name !== "");
const FIELD = "[data-composer-field] [data-message]";
const MIC = "[data-tung-dictate]";
const USE = '[data-tung-dictation="use"]:not(:disabled, [data-disabled])';
const SEND = '[data-tung-dictation="send"]';
const DISCARD = '[data-tung-dictation="discard"]';
const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const words = `document.querySelector(${JSON.stringify(FIELD)}).textContent`;
const heard = (seconds: number) =>
	`(() => { const [m, s] = (document.querySelector("[data-tung-dictating=recording] canvas + span")?.textContent ?? "0:0").split(":"); return m * 60 + +s >= ${seconds}; })()`;
const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Has the page keep the microphone it is given, for a test to look at. */
const CATCH = `(() => { const media = navigator.mediaDevices; const ask = media.getUserMedia.bind(media); media.getUserMedia = async (what) => (window.stream = await ask(what)); })()`;
const options = { skip: BROWSER_SKIP || NO_VOICE, timeout: 45_000 };

async function open(viewport: Viewport, signal: AbortSignal) {
	const page = await openPage(
		{
			plugins: [at("../"), ...BESIDE.map((name) => at(`../../${name}/`)), TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport,
			colorScheme: "light",
		},
		context,
	);
	let closed: Promise<unknown> | undefined;
	const close = () => {
		closed ??= page.close(context).then(() => rm(RECORDINGS, { recursive: true, force: true }));
		return closed;
	};
	// A test that ran out of time leaves nothing running.
	signal.addEventListener("abort", () => void close());
	const { browser, server } = page;
	const sessions = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const provider = await testModelProvider(server, { workspace: pi, by: page.as, script: ["Fine."] }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const by = { kind: "person", person: page.as.person } as const;
		const make = async (name: string) =>
			(await makeWorkspace(things, SessionWorkspace, { workspace: pi, name, input: { model }, by }, ctx)).workspace;
		return [await make("The settings"), await make("Another")] as const;
	}, context);
	const shoot = async (name: string) => {
		if (process.env.DICTATION_SHOTS === undefined) return;
		for (const scheme of ["dark", "light"] as const) {
			await browser.colorScheme(scheme);
			await rest(350);
			await browser.screenshot(join(process.env.DICTATION_SHOTS, `${name}-${scheme}.png`));
		}
	};
	return { close, browser, sessions, shoot, go: (id: string) => page.open(`/at/w/${id}?app=${CodingApp}`) };
}

it("writes what is said into the message, whatever a phone does meanwhile", options, async (t) => {
	const { close, browser, sessions, shoot, go } = await open(PHONE, t.signal);
	const look = (how: "visible" | "hidden") =>
		browser.evaluate(
			`(() => { Object.defineProperty(document, "visibilityState", { configurable: true, value: "${how}" }); document.dispatchEvent(new Event("visibilitychange")); })()`,
		);
	try {
		await go(sessions[0]);
		await browser.wait(there(MIC));
		await browser.evaluate(CATCH);
		await browser.click(FIELD);
		await browser.type(FIELD, "Please:");
		await shoot("phone-before");
		const send = await browser.box("[data-composer-send]");
		await browser.click(MIC);
		await browser.wait(heard(1));
		// Send stands where it always does.
		const use = await browser.box(SEND);
		for (const side of ["x", "y", "width", "height"] as const)
			assert.ok(Math.abs(use[side] - send[side]) < 1, `${side}: ${use[side]}, Send's ${send[side]}`);
		assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);

		// No connection for a while.
		await browser.call("Network.enable");
		const network = { latency: 0, downloadThroughput: -1, uploadThroughput: -1 };
		await browser.call("Network.emulateNetworkConditions", { ...network, offline: true });
		await browser.wait(heard(5));
		await shoot("phone-recording");
		await browser.call("Network.emulateNetworkConditions", { ...network, offline: false });

		// The phone takes the microphone while the page is in the back, and it is asked for again at its return.
		await look("hidden");
		await browser.evaluate(`window.stream.getAudioTracks()[0].dispatchEvent(new Event("ended"))`);
		await browser.wait(`${there("[data-tung-dictating=recording]")} && !(${there("[data-tung-dictating] canvas")})`);
		await shoot("phone-quiet");
		await look("visible");
		// The voice begins anew with the microphone: both its languages are heard to their end.
		await browser.wait(heard(12));
		await browser.click(USE);
		const since = Date.now();
		await browser.wait(there("[data-tung-dictating=writing]"));
		await shoot("phone-writing");
		await browser.wait(`!(${there("[data-tung-dictating]")})`);
		t.diagnostic(`written down after ${Date.now() - since} ms`);
		const said = await browser.evaluate<string>(words);
		assert.match(said, /^Please: .*(button|browser tests)/i);
		assert.match(said, /cài đặt|kiểm tra/i);
		await browser.wait(there("[data-composer-send]"));
		await shoot("phone-after");
		const [person = ""] = await readdir(RECORDINGS);
		await rest(500);
		assert.deepEqual(await readdir(join(RECORDINGS, person)), [], "the sound is gone");
		assert.equal(
			await browser.evaluate("window.stream.getTracks().every((each) => each.readyState === 'ended')"),
			true,
		);
	} finally {
		await close();
	}
});

it("keeps what was said for whoever comes back to it, on a desktop", options, async (t) => {
	const { close, browser, sessions, shoot, go } = await open(DESKTOP, t.signal);
	try {
		await go(sessions[0]);
		await browser.wait(there(MIC));
		await browser.click(MIC);
		await browser.wait(heard(4));
		await shoot("desktop-recording");
		// The page is thrown away; so much later that nobody says it any more, it is there again.
		await browser.reload();
		await browser.wait(there(MIC));
		const [person = ""] = await readdir(RECORDINGS);
		const [id = ""] = await readdir(join(RECORDINGS, person));
		const then = new Date(Date.now() - 30_000);
		const pieces = (await readdir(join(RECORDINGS, person, id))).filter((name) => /^\d+-\d+$/.test(name));
		assert.ok(pieces.length > 0);
		for (const name of pieces) await utimes(join(RECORDINGS, person, id, name), then, then);
		await browser.reload();
		await browser.wait(there("[data-tung-dictating=left]"));
		await shoot("desktop-left");
		await browser.click(DISCARD);
		await browser.wait(there(MIC));

		// Enter sends it, written down by the real model.
		await browser.click(MIC);
		await browser.wait(heard(5));
		await browser.enter();
		await browser.wait(`${words} === ""`);
		await browser.wait(
			`/button|settings|browser|cài đặt/i.test(document.querySelector("[data-transcript]")?.innerText ?? "")`,
		);
		await browser.wait(`document.activeElement.matches("[data-message]")`);

		// Gone to another session, the microphone is off; back again, what was said waits.
		await browser.evaluate(CATCH);
		await browser.click(MIC);
		await browser.wait(heard(2));
		const to = (id: string) =>
			browser.evaluate(`document.querySelector('[data-coding-sidebar] a[href*="${id}"]').click()`);
		await to(sessions[1]);
		await browser.wait("window.stream.getTracks().every((each) => each.readyState === 'ended')");
		assert.equal(await browser.evaluate(there("[data-tung-dictating]")), false);
		await to(sessions[0]);
		await browser.wait(there("[data-tung-dictating=left]"));
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});
