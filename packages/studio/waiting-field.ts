// The message field while a message that waits is changed in it: its words are put there and taken out as a person would,
// and Send, by its button or by a key, is told of before Pi hears of it.
import { Composer } from "@earendil-works/elanor-react";
import { type Command, useKeyMatch } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useMemo } from "react";
import { messages } from "./messages.ts";
import type { Written } from "./waiting-words.ts";

const TOUCH = "(pointer: coarse)";
const FIELD = "[data-message]";
const SEND = "[data-composer-send]";

export type Field = {
	readonly read: () => Written;
	/** Has `written` stand there in place of what does. `focus`: the person goes on writing in it. */
	readonly write: (written: Written, focus: boolean) => void;
	/** Adds `written` on a line of its own. */
	readonly add: (written: Written) => void;
	/** Puts a phone's keyboard down, as a tap on Send does. */
	readonly rest: () => void;
};

/** The field of `composer`, whose parts the caller is one of. */
export function useField(composer: HTMLElement | undefined): Field {
	const actions = Composer.useActions();
	return useMemo(() => {
		const insert = (written: Written, options?: { readonly startLine: boolean }) =>
			actions.insert([...written] as Parameters<typeof actions.insert>[0], options);
		return {
			read: () => actions.getValue() as Written,
			write: (written, focus) => {
				const field = composer?.querySelector<HTMLElement>(FIELD);
				if (!field) return;
				const had = document.activeElement === field;
				// Elanor's field takes a new value from nobody but its owner: all of it is selected and typed over.
				actions.focus({ at: "end" });
				getSelection()?.selectAllChildren(field);
				document.execCommand("delete");
				insert(written);
				actions.clearHistory();
				if (focus || had) actions.focus({ at: "end" });
				else actions.blur();
			},
			add: (written) => insert(written, { startLine: true }),
			rest: () => matchMedia(TOUCH).matches && actions.blur(),
		};
	}, [actions, composer]);
}

// Pi's keys in the field, by their names (`composer-keys.ts` of the transcript plugin): a person may have others.
const named = (id: string): Command => ({ id: `pi.transcript.${id}`, title: messages.message("queue") });
const Send = named("send");
const Queue = named("queue");
const SendOther = named("send-other");

/** While `on`, whatever would send what is in `composer`'s field calls `send` instead, and Escape calls `leave`. */
export function useSendInstead(
	composer: HTMLElement | undefined,
	on: boolean,
	does: { readonly send: (tapped: boolean) => void; readonly leave: () => void },
): void {
	const isSend = useKeyMatch(Send);
	const isQueue = useKeyMatch(Queue);
	const isOther = useKeyMatch(SendOther);
	const pressed = useEffectEvent((event: KeyboardEvent) => {
		const field = event.target instanceof Element ? event.target.closest(FIELD) : null;
		// A list open at the caret, and an input method, have their keys first.
		if (field === null || event.isComposing || field.hasAttribute("data-popup-open")) return;
		const sends = isQueue(event) || isOther(event) || (!matchMedia(TOUCH).matches && isSend(event));
		if (!sends && event.key !== "Escape") return;
		take(event);
		if (sends) does.send(false);
		else does.leave();
	});
	const clicked = useEffectEvent((event: MouseEvent) => {
		if (!(event.target instanceof Element) || event.target.closest(SEND) === null) return;
		take(event);
		// Its menu sends too, in ways that make no sense for one that waits already.
		if (event.type === "click") does.send(true);
	});
	useEffect(() => {
		if (!on || composer === undefined) return;
		const all = { capture: true };
		composer.addEventListener("keydown", pressed, all);
		composer.addEventListener("click", clicked, all);
		composer.addEventListener("contextmenu", clicked, all);
		return () => {
			composer.removeEventListener("keydown", pressed, all);
			composer.removeEventListener("click", clicked, all);
			composer.removeEventListener("contextmenu", clicked, all);
		};
	}, [on, composer]);
}

function take(event: Event): void {
	event.preventDefault();
	event.stopImmediatePropagation();
}
