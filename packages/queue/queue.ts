// Pi's own Queue: a message that waits until the agent is done. Pi offers it as a key of the field and in Send's menu,
// and gives plugins no call for it, so what is held presses that key: the whole message goes the way it always does.
import { type Command, useKeyMatch } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { messages } from "./messages.ts";

/** Pi's command, by its name (`composer-keys.ts` of the transcript plugin): which key it has is the person's to say. */
const Queue: Command = { id: "pi.transcript.queue", title: messages.message("queue") };

const NAMED = ["Enter", "Escape", "Tab", " ", "Backspace", "Delete", "Insert", "Home", "End", "PageUp", "PageDown"];
const ARROWS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
const SYMBOLS = "Backquote Minus Equal BracketLeft BracketRight Backslash Semicolon Quote Comma Period Slash";
type Key = Pick<KeyboardEventInit, "key" | "code">;
const KEYS: readonly Key[] = [
	...[...NAMED, ...ARROWS, ...Array.from({ length: 12 }, (_, at) => `F${at + 1}`)].map((key) => ({ key, code: key })),
	...Array.from("abcdefghijklmnopqrstuvwxyz", (key) => ({ key, code: `Key${key.toUpperCase()}` })),
	...Array.from("0123456789", (key) => ({ key, code: `Digit${key}` })),
	...SYMBOLS.split(" ").map((code) => ({ key: "Unidentified", code })),
];

/** A press `matches` takes: Pi's own key first, then whichever a person gave it. */
export function keyFor(matches: (event: KeyboardEvent) => boolean): KeyboardEventInit | undefined {
	const tries = (key: Key, held: number): KeyboardEventInit | undefined => {
		const init = {
			...key,
			altKey: (held & 1) !== 0,
			ctrlKey: (held & 2) !== 0,
			metaKey: (held & 4) !== 0,
			shiftKey: (held & 8) !== 0,
		};
		return matches(new KeyboardEvent("keydown", init)) ? init : undefined;
	};
	const pi = tries({ key: "Enter", code: "Enter" }, 1);
	if (pi !== undefined) return pi;
	for (const key of KEYS)
		for (let held = 0; held < 16; held++) {
			const found = tries(key, held);
			if (found !== undefined) return found;
		}
	return undefined;
}

/** The press that queues; `undefined` where a person took the key away. */
export function useQueueKey(): KeyboardEventInit | undefined {
	const matches = useKeyMatch(Queue);
	return useMemo(() => keyFor(matches), [matches]);
}

/** Presses `key` in `composer`'s field: its message goes, to wait for a working agent's end. */
export function pressQueue(composer: Element, key: KeyboardEventInit): void {
	const field = composer.querySelector<HTMLElement>("[data-message]");
	if (field === null) return;
	// With its list of names or commands open the field leaves keys to that. Send doesn't, and this is Send.
	const listed = field.hasAttribute("data-popup-open");
	field.removeAttribute("data-popup-open");
	field.dispatchEvent(new KeyboardEvent("keydown", { ...key, bubbles: true, cancelable: true }));
	if (listed && field.hasAttribute("aria-controls")) field.setAttribute("data-popup-open", "");
	// Many phone keyboards hold on to the word being written, and the field to its text until they let go. In and out at
	// once, the keyboard stays.
	if (field.hasAttribute("data-composing") && document.activeElement === field) {
		field.blur();
		field.focus();
	}
}
