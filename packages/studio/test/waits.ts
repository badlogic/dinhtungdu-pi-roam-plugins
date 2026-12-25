// What the tests of the messages that wait share: a Pi whose agent works until it is let go (`held.ts`), and the ways to
// queue, read and press them.
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
	sessionOf,
} from "@earendil-works/pi-roam/v1";
import { ROOT_CONVERSATION, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { Waiting } from "../waiting.ts";
import { openHeld, rest, there, WORKS } from "./held.ts";
import { FIELD } from "./pi.ts";

export const says = (words: string) =>
	`document.querySelector("[data-transcript]")?.innerText.includes(${JSON.stringify(words)}) === true`;

const LINES = `[...document.querySelectorAll("[data-studio-waits] [data-studio-change]")].map((line) => line.textContent)`;

export async function openWaits(viewport: Viewport, signal: AbortSignal, beside: readonly string[] = []) {
	const held = await openHeld(viewport, signal, beside);
	const { browser } = held;
	const device = viewport.phone ? "phone" : "desktop";
	const press = (selector: string) => browser.click(selector);
	const hover = async (selector: string) =>
		browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...(await held.middle(selector)) });
	const key = async (key: string) => {
		const code = { Enter: 13, ArrowUp: 38, ArrowDown: 40 }[key];
		for (const type of ["rawKeyDown", "keyUp"])
			await browser.call("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code });
	};
	return {
		held,
		hover,
		key,
		browser,
		press,
		/** The line at place `at`, from 1. */
		line: (at: number) => `[data-studio-waiting] li:nth-child(${at})`,
		/** What Pi calls them, in their order. */
		ids: () =>
			browser.evaluate<number[]>(
				`[...document.querySelectorAll("[data-studio-waits]")].map((line) => Number(line.dataset.studioWaits))`,
			),
		/** Has the same person do something about them on another device. */
		elsewhere: async (does: (line: Reference<typeof Waiting>, ctx: Ctx<PiRoamPrincipal>) => Promise<unknown>) =>
			(await held.page.server.client(held.page.as, context)).root(
				async (ctx) =>
					does(await ctx.get(Waiting, { session: sessionOf(held.session), conversation: ROOT_CONVERSATION }), ctx),
				context,
			),
		lines: () => browser.evaluate<string[]>(LINES),
		/** Waits until these stand there, in this order. */
		stand: (...words: string[]) =>
			browser.wait(`JSON.stringify(${LINES}) === ${JSON.stringify(JSON.stringify(words))}`),
		/** What stands in the field. */
		text: `document.querySelector(${JSON.stringify(FIELD)}).textContent.replace(/\\u200b|\\ufeff/g, "").trim()`,
		/** Writes `words` in place of what stands in the field. */
		write: async (words: string) => {
			await browser.evaluate(
				`(() => { const field = document.querySelector(${JSON.stringify(FIELD)}); field.focus(); getSelection().selectAllChildren(field); document.execCommand("delete"); })()`,
			);
			if (words !== "") await browser.call("Input.insertText", { text: words });
		},
		/** Signs stand under each other over the field's first button, and crosses over its last. */
		aligned: () =>
			browser.evaluate<number[]>(`(() => {
	const middle = (selector) => { const { left, right } = document.querySelector(selector).getBoundingClientRect(); return (left + right) / 2; };
	return [middle("[data-studio-grip] svg") - middle("[data-composer-attach] svg"), middle("[data-studio-take-back] svg") - middle("[data-composer-stop] svg")];
})()`),
		begin: async () => {
			await held.open(held.session);
			await held.write("Begin with this");
			await press("[data-composer-send]");
			await browser.wait(there(WORKS));
		},
		/** Queues `words` by Pi's key for it. */
		queue: async (words: string) => {
			await held.write(words);
			await browser.evaluate(
				`document.querySelector("[data-message]").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", altKey: true, bubbles: true, cancelable: true }))`,
			);
			await browser.wait(`(${LINES}).includes(${JSON.stringify(words)})`);
		},
		/** Picks `name` of what the line at `at` has behind its dots. */
		does: async (at: number, name: string, seen?: () => Promise<void>) => {
			if (!viewport.phone) await hover(`[data-studio-waiting] li:nth-child(${at})`);
			await press(`[data-studio-waiting] li:nth-child(${at}) [data-studio-more]`);
			await browser.wait(there(`[data-studio-does="${name}"]`));
			// A sheet is on its way up for a moment.
			await browser.wait(
				`!document.getAnimations().some(({ effect, playState }) => playState === "running" && effect.target?.contains(document.querySelector('[data-studio-does="${name}"]')))`,
			);
			await seen?.();
			await press(`[data-studio-does="${name}"]`);
		},
		shoot: async (name: string) => {
			if (process.env.HOLD_SHOTS === undefined) return;
			for (const scheme of ["dark", "light"] as const) {
				await browser.colorScheme(scheme);
				await rest(350);
				await held.shoot(`${device}-waits-${name}-${scheme}`);
			}
		},
	};
}
