// A drag of something that can be a tab: from the Library or the customize panel onto the tabs, or a tab among the tabs.
// One at a time, kept outside React so both ends share it. With a mouse it starts by moving; on touch by holding, as a
// plain drag there scrolls (but for a tab while customizing, which has nothing to scroll).
import { type PointerEvent as ReactPointerEvent, useSyncExternalStore } from "react";
import type { Tab } from "./model.ts";

export type Drag = {
	readonly tab: Tab;
	readonly name: string;
	readonly from: "tabs" | "list";
	readonly x: number;
	readonly y: number;
	readonly touch: boolean;
};

type Ends = { readonly dropped: (drag: Drag) => void };

const FAR = 6;
const HOLD_LIST_MS = 320;
const HOLD_TAB_MS = 450;

let current: Drag | undefined;
let ends: Ends | undefined;
const readers = new Set<() => void>();

function show(next: Drag | undefined): void {
	current = next;
	for (const read of readers) read();
}

export function useDrag(): Drag | undefined {
	return useSyncExternalStore(
		(read) => {
			readers.add(read);
			return () => readers.delete(read);
		},
		() => current,
	);
}

/** The dock takes the drops while it is mounted. */
export function takeDrops(to: Ends): () => void {
	ends = to;
	return () => {
		if (ends === to) ends = undefined;
	};
}

/** The click a drag or a hold ends with is no press of what lies under it. */
function swallowClick(): void {
	const stop = (event: Event) => {
		event.preventDefault();
		event.stopPropagation();
	};
	window.addEventListener("click", stop, { capture: true, once: true });
	setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 80);
}

/** Begins watching a press that may become a drag; `held`: what holding a tab does while not customizing. */
export function press(
	event: ReactPointerEvent,
	{ tab, name, from, held }: Pick<Drag, "tab" | "name" | "from"> & { readonly held?: (() => void) | undefined },
): void {
	if (event.button !== 0 || current !== undefined) return;
	const { pointerId, clientX, clientY } = event;
	const touch = event.pointerType !== "mouse";
	const atOnce = !touch || (from === "tabs" && held === undefined);
	const lift = (x: number, y: number) => show({ tab, name, from, x, y, touch });
	const done = new AbortController();
	const { signal } = done;
	let opened = false;
	const timer = setTimeout(
		() => {
			if (held !== undefined) {
				opened = true;
				held();
			} else if (touch && from === "list") lift(clientX, clientY);
		},
		from === "tabs" ? HOLD_TAB_MS : HOLD_LIST_MS,
	);
	const end = () => {
		clearTimeout(timer);
		done.abort();
	};
	window.addEventListener(
		"pointermove",
		(move) => {
			if (move.pointerId !== pointerId) return;
			if (current !== undefined) return show({ ...current, x: move.clientX, y: move.clientY });
			if (Math.hypot(move.clientX - clientX, move.clientY - clientY) < FAR) return;
			clearTimeout(timer);
			if (atOnce && !opened) lift(move.clientX, move.clientY);
			else if (!opened) end();
		},
		{ signal },
	);
	window.addEventListener(
		"pointerup",
		(up) => {
			if (up.pointerId !== pointerId) return;
			end();
			const drag = current;
			if (drag !== undefined || opened) swallowClick();
			show(undefined);
			if (drag !== undefined) ends?.dropped(drag);
		},
		{ signal },
	);
	window.addEventListener(
		"pointercancel",
		(cancel) => {
			if (cancel.pointerId !== pointerId) return;
			end();
			show(undefined);
		},
		{ signal },
	);
	// A lifted row no longer scrolls its list.
	window.addEventListener("touchmove", (move) => current !== undefined && move.cancelable && move.preventDefault(), {
		signal,
		passive: false,
	});
}
