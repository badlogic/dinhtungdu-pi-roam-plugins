// A page whose microphone and whose server are a test's own: how each state of a recording looks needs no voice, no
// whisper.cpp and no waiting. `spoken.ts` has the real ones.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { PATH, type Written } from "../route.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.DICTATION_BESIDE?.split(",") ?? []).filter((name) => name !== "");
export const FIELD = "[data-composer-field] [data-message]";
export const MIC = "[data-tung-dictate]";
export const USE = '[data-tung-dictation="use"]';
export const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;

/**
 * `voice`: how loud it speaks, 0 to 1. `microphone`: an error's name, `never` for one nobody has allowed yet.
 * `written` is what the server says to a recording's end, held back while it is `null`; `left` what waits from
 * before, `missing` what isn't installed.
 */
type Pretended = {
	voice: number;
	microphone: string | null;
	written: Written | null;
	left: number | null;
	missing: string | null;
};
const PRETEND = `(() => {
	const now = window.pretended = { voice: 0.5, microphone: null, written: null, left: null, missing: null, dropped: 0, streams: [] };
	const answer = (value) => new Response(JSON.stringify(value), { headers: { "content-type": "application/json" } });
	const ask = window.fetch.bind(window);
	window.fetch = async (url, how = {}) => {
		if (!String(url).startsWith(${JSON.stringify(PATH)})) return ask(url, how);
		if (how.method === "POST") {
			while (now.written === null) await new Promise((done) => setTimeout(done, 50));
			return answer(now.written);
		}
		if (how.method === "DELETE") now.dropped++;
		if (String(url).endsWith("/ready")) return answer({ missing: now.missing });
		if (how.method !== undefined) return answer({});
		return answer(now.left === null ? null : { id: crypto.randomUUID(), seconds: now.left });
	};
	navigator.mediaDevices.getUserMedia = async () => {
		if (now.microphone === "never") await new Promise(() => {});
		if (now.microphone !== null) throw new DOMException("", now.microphone);
		const sound = new AudioContext();
		const tone = new OscillatorNode(sound, { frequency: 180 });
		const loud = new GainNode(sound, { gain: 0 });
		const out = sound.createMediaStreamDestination();
		tone.connect(loud).connect(out);
		tone.start();
		let n = 0;
		setInterval(() => {
			const syllable = Math.abs(Math.sin(++n * 0.9)) * Math.max(0, Math.sin(n * 0.17) + 0.45);
			loud.gain.setTargetAtTime(now.voice * syllable * 0.35, sound.currentTime, 0.02);
		}, 70);
		now.streams.push(out.stream);
		return out.stream;
	};
})()`;

export async function open(viewport: Viewport, signal: AbortSignal, beside: readonly string[] = BESIDE) {
	const page = await openPage(
		{
			plugins: [at("../"), ...beside.map((name) => at(`../../${name}/`)), TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport,
			colorScheme: "light",
		},
		context,
	);
	let closed: Promise<unknown> | undefined;
	const close = () => {
		closed ??= page.close(context);
		return closed;
	};
	// A test that ran out of time leaves nothing running.
	signal.addEventListener("abort", () => void close());
	const { browser, server } = page;
	const sessions = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const script = [callAnswer("bash", { command: "sleep 30" }), "Fine."];
		const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const by = { kind: "person", person: page.as.person } as const;
		const make = async (name: string) =>
			(await makeWorkspace(things, SessionWorkspace, { workspace: pi, name, input: { model }, by }, ctx)).workspace;
		return [await make("The settings"), await make("Another")] as const;
	}, context);
	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: PRETEND });
	await page.open(`/at/w/${sessions[0]}?app=${CodingApp}`);
	await browser.wait(there(MIC));
	return {
		browser,
		close,
		pretend: (what: Partial<Pretended>) =>
			browser.evaluate(`void Object.assign(window.pretended, ${JSON.stringify(what)})`),
		/** At `state` of a recording. */
		until: (state: string) => browser.wait(there(`[data-tung-dictating="${state}"]`)),
		/** By Coding's sidebar, to the first session or the other one. */
		go: async (to: 0 | 1) => {
			await browser.evaluate(`document.querySelector('[data-coding-sidebar] a[href*="${sessions[to]}"]').click()`);
			await browser.wait(`location.pathname.includes("${sessions[to]}")`);
		},
		shoot: async (name: string) => {
			if (process.env.DICTATION_SHOTS === undefined) return;
			for (const scheme of ["dark", "light"] as const) {
				await browser.colorScheme(scheme);
				await new Promise((done) => setTimeout(done, 350));
				await browser.screenshot(join(process.env.DICTATION_SHOTS, `${name}-${scheme}.png`));
			}
		},
	};
}
