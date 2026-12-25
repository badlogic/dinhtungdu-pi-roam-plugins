// A Pi whose agent works until it is let go, for the tests that hold Send: a message sent meanwhile steers it, one that
// is queued waits. HOLD_SHOTS=<folder> keeps pictures.
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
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
import { FIELD } from "./pi.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export const SEND = "[data-composer-send]:not([data-disabled], :disabled)";
export const SIGN = "[data-studio-hold]";
export const WORKS = "[data-composer][data-studio-works]";
export const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
export const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));

export async function openHeld(viewport: Viewport, signal: AbortSignal, beside: readonly string[] = []) {
	const folder = await mkdtemp(join(tmpdir(), "studio-hold-"));
	const go = join(folder, "go");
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
		closed ??= writeFile(go, "").then(() => page.close(context));
		return closed;
	};
	// A test that ran out of time leaves nothing running.
	signal.addEventListener("abort", () => void close());
	const { browser, server } = page;
	const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const script = [callAnswer("bash", { command: `until [ -e ${go} ]; do sleep 0.1; done` }), "All done.", "And that."];
	const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
	const made = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: page.as.person } as const;
		const input = { folder, model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
		const { workspace: shop } = await makeWorkspace(things, Project, { workspace: pi, name: "shop", input, by }, ctx);
		const { workspace: session } = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: shop, name: "Add Apple Pay", input: {}, by },
			ctx,
		);
		return { shop, session };
	}, context);
	/** Opens `where` with `text` written in its field. */
	const write = async (text: string) => {
		await browser.wait(there(FIELD));
		await browser.click(FIELD);
		await browser.type(FIELD, text);
		await browser.wait(there(SEND));
	};
	return {
		page,
		browser,
		...made,
		write,
		close,
		open: (where: string) => page.open(`/at/w/${where}?app=${CodingApp}`),
		/** Lets the agent's work end. */
		release: () => writeFile(go, ""),
		/** The middle of what `selector` finds. */
		middle: async (selector: string) => {
			const { x, y, width, height } = await browser.box(selector);
			return { x: x + width / 2, y: y + height / 2 };
		},
		said: () => browser.evaluate<string>(`document.querySelector("[data-transcript]")?.innerText ?? ""`),
		shoot: async (name: string) => {
			const folder = process.env.HOLD_SHOTS;
			if (folder !== undefined) await browser.screenshot(join(folder, `${name}.png`));
		},
	};
}

/** How often `words` stand in `text`. */
export const times = (text: string, words: string) => text.split(words).length - 1;
