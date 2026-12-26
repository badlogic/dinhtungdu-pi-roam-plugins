// A Pi whose agent works until it is let go, for the tests that hold Send: a message sent meanwhile steers it, one that
// is queued waits. HOLD_SHOTS=<folder> keeps pictures, QUEUE_BESIDE=studio,replies runs them with other plugins on.
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type ThingId, ThingsList, until } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	openPage,
	owner,
	ROOT_CONVERSATION,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = process.env.QUEUE_BESIDE?.split(",") ?? [];
export const FIELD = "[data-composer-field] [contenteditable], [data-composer-field] textarea";
export const SEND = "[data-composer-send]:not([data-disabled], :disabled)";
export const SIGN = "[data-queue-hold]";
export const WORKS = "[data-composer][data-queue-works]";
/** `words` wait over the message field. */
export const waits = (words: string) =>
	`[...document.querySelectorAll("[data-queue-waits]")].some((line) => line.textContent.includes(${JSON.stringify(words)}))`;
export const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
export const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));

export async function openHeld(viewport: Viewport, signal: AbortSignal, beside: readonly string[] = []) {
	const folder = await mkdtemp(join(tmpdir(), "queue-hold-"));
	const go = join(folder, "go");
	const page = await openPage(
		{
			plugins: [
				at("../"),
				...[...new Set([...BESIDE, ...beside])].map((name) => at(`../../${name}/`)),
				TEST_MODEL_PROVIDER,
			],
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
	/** The message box, which Studio has small on a phone until its keyboard sign is pressed. */
	const opened = async () => {
		const small = await browser.evaluate<boolean>(there('[data-studio-chat="rest"]'));
		await browser.click(small ? "[data-studio-write]" : FIELD);
	};
	/** Opens `where` with `text` written in its field. */
	const write = async (text: string) => {
		await browser.wait(there(FIELD));
		await opened();
		await browser.type(FIELD, text);
		await browser.wait(there(SEND));
	};
	/** Takes the model away in the middle of the work, which ends it there; and gives the session another. */
	const model = {
		goes: () =>
			server.host.root(
				async (ctx) => (await ctx.get(Things, {})).remove({ thing: provider as unknown as ThingId }, ctx),
				context,
			),
		comes: async () => {
			const again = { workspace: pi, by: page.as, script: ["", "Back at it."] };
			const provider = await testModelProvider(server, again, context);
			await (await server.client(page.as, context)).root(async (ctx) => {
				const listed = await ctx.get(ThingsList, { workspace: made.session, kind: AgentKind.name, from: "" });
				const { rows } = await until(listed.list, (now) => now.rows.length > 0, ctx);
				const agent = await ctx.get(AgentKind.contract, {
					workspace: made.session,
					thing: rows[0]?.thing as never,
				});
				await agent.setModel?.(
					{ conversation: ROOT_CONVERSATION, model: { provider, model: ids.model("faux-1"), thinking: "off" } },
					ctx,
				);
			}, context);
		},
	};
	return {
		page,
		browser,
		model,
		...made,
		write,
		opened,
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
