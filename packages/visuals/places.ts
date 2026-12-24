// The code blocks of the agent's answers that are drawings, found in the page as it changes. Pi gives a plugin no part
// in an answer, so a drawing stands inside its block's own element: it goes when the block goes, and without this plugin
// the block is there as it was written.
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { kindOf, type Reply, replyIn } from "./source.ts";

/** A block to draw, and where. */
export type Place = {
	readonly key: number;
	readonly host: HTMLElement;
	readonly block: HTMLElement;
	readonly code: string;
	/** Its answer still writes it. */
	readonly writing: boolean;
	/** What its form was last answered with, by a message further down the conversation. */
	readonly reply: Reply | undefined;
	readonly conversation: string;
	readonly session: string | undefined;
};

const BLOCKS = "[data-transcript-answer] [data-transcript-markdown] [data-code-snippet]";
/** A block of one line looks the same written and being written: it is written once it stayed as it is this long. */
const SETTLES_MS = 1_000;
let keys = 0;

export function usePlaces(): readonly Place[] {
	const [places, setPlaces] = useState<readonly Place[]>([]);
	useEffect(() => {
		let again: ReturnType<typeof setTimeout> | undefined;
		const known = new Map<HTMLElement, Place>();
		const inked = new WeakMap<Element, string>();
		const lines = new WeakMap<HTMLElement, { readonly text: string; readonly since: number }>();
		/** Whether `block`, of the one line `text`, may still be written; looks again when it can be told. */
		const unsettled = (block: HTMLElement, text: string): boolean => {
			const line = lines.get(block);
			if (line?.text !== text) lines.set(block, { text, since: performance.now() });
			else if (performance.now() - line.since >= SETTLES_MS) return false;
			clearTimeout(again);
			again = setTimeout(look, SETTLES_MS + 50);
			return true;
		};
		const look = () => {
			let changed = false;
			const seen = new Set<HTMLElement>();
			const messages = [...document.querySelectorAll<HTMLElement>("[data-transcript-user]")];
			for (const block of document.querySelectorAll<HTMLElement>(BLOCKS)) {
				const code = block.querySelector("pre code");
				const transcript = block.closest<HTMLElement>("[data-transcript]");
				if (code === null || transcript === null) continue;
				const text = code.textContent ?? "";
				// Pi marks the complete lines of a block only while it is written.
				const writing =
					code.querySelector("[data-line-complete]") !== null ||
					(!text.includes("\n") && kindOf(text, true) !== "code" && unsettled(block, text));
				const kind = kindOf(text, writing);
				if (kind === "code") {
					delete block.dataset.tungVisual;
					continue;
				}
				if (kind === "maybe") {
					block.dataset.tungVisual = "maybe";
					continue;
				}
				seen.add(block);
				const before = known.get(block);
				const reply = writing ? undefined : answered(block, transcript, text, messages);
				if (before?.code === text && before.writing === writing && same(before.reply, reply)) continue;
				let host = before?.host;
				if (host === undefined) {
					host = document.createElement("div");
					host.dataset.tungVisualHost = "";
					block.append(host);
				}
				block.dataset.tungVisual = "drawn";
				known.set(block, {
					key: before?.key ?? keys++,
					host,
					block,
					code: text,
					writing,
					reply,
					conversation: transcript.dataset.transcript ?? "",
					session: sessionOf(block),
				});
				changed = true;
			}
			for (const [block, { host }] of known)
				if (!seen.has(block)) {
					host.remove();
					known.delete(block);
					changed = true;
				}
			// At once, before the page is laid out: a transcript keeps its place by its rows' heights, and must not see a
			// block without its drawing.
			if (changed) flushSync(() => setPlaces([...known.values()]));
			for (const { host, writing } of known.values()) if (writing) keepInk(host, inked);
		};
		const page = new MutationObserver((changes) => {
			// What a drawing changes in itself is no news.
			if (changes.some(({ target }) => !(target.parentElement?.closest("[data-tung-visual-host]") ?? false))) look();
			else for (const { host, writing } of known.values()) if (writing) keepInk(host, inked);
		});
		page.observe(document.body, { childList: true, characterData: true, subtree: true });
		queueMicrotask(look);
		return () => {
			page.disconnect();
			clearTimeout(again);
			for (const { block, host } of known.values()) {
				host.remove();
				delete block.dataset.tungVisual;
			}
		};
	}, []);
	return places;
}

/** The last of `messages` after `block`, in its transcript, that answers the form it draws. */
function answered(
	block: HTMLElement,
	transcript: HTMLElement,
	code: string,
	messages: readonly HTMLElement[],
): Reply | undefined {
	if (!code.includes("Form(")) return undefined;
	for (const message of messages.toReversed()) {
		if (!(block.compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING)) return undefined;
		if (!transcript.contains(message)) continue;
		const reply = replyIn(code, message.textContent ?? "");
		if (reply !== undefined) return reply;
	}
	return undefined;
}

const same = (a: Reply | undefined, b: Reply | undefined) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Tells every element with words in `host` its own colour, again when its look changes (see `visuals.module.css`). */
function keepInk(host: HTMLElement, inked: WeakMap<Element, string>): void {
	const found: [HTMLElement, string][] = [];
	for (const element of host.querySelectorAll<HTMLElement>("*")) {
		const look = element.getAttribute("class") ?? "";
		if (inked.get(element) === look || ![...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE))
			continue;
		inked.set(element, look);
		found.push([element, getComputedStyle(element).color]);
	}
	for (const [element, color] of found) element.style.setProperty("--tung-ink", color);
}

/** The session `element` shows in: the coding app's frame, or a session's own view. */
function sessionOf(element: HTMLElement): string | undefined {
	return (
		element.closest<HTMLElement>("[data-transcript-session]")?.dataset.transcriptSession ??
		element.closest<HTMLElement>("[data-coding-session]")?.dataset.codingSession
	);
}
