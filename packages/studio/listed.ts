// The sessions the sidebar lists, as it lists them: each row's creature says so while it is mounted. The slim column
// beside a hidden sidebar shows these and no others, in the same order (Pi keeps the list mounted while it is hidden),
// so what a person folded away, and what a plugin keeps out of the list, stays out of it too, and what a plugin's style
// puts first in it (`order`: Tasks' conversations) comes first.
import type { RailRow } from "@earendil-works/pi-roam/v1/web/coding";
import { type RefObject, useLayoutEffect, useSyncExternalStore } from "react";

export type ListedSession = Extract<RailRow, { readonly kind: "workspace" }>;

const mounted = new Map<HTMLElement, ListedSession>();
const watchers = new Set<() => void>();
let shown: readonly ListedSession[] = [];
let waiting = false;

/** Once for all the rows of a change, after the page has them all. */
function changed(): void {
	if (waiting) return;
	waiting = true;
	queueMicrotask(() => {
		waiting = false;
		const next = [...mounted]
			.filter(([mark]) => isDrawn(mark))
			.sort(([a], [b]) => inTurn(a, b))
			.map(([, row]) => row);
		if (next.length === shown.length && next.every((row, at) => row === shown[at])) return;
		shown = next;
		for (const tell of watchers) tell();
	});
}

/** Which of two in the list is seen first: by the `order` of the rows they are in, then as they stand in the page. */
function inTurn(a: HTMLElement, b: HTMLElement): number {
	let [one, other] = [a, b];
	while (one.parentElement !== null && !one.parentElement.contains(b)) one = one.parentElement;
	while (other.parentElement !== null && !other.parentElement.contains(a)) other = other.parentElement;
	const orderOf = (row: HTMLElement) => Number(getComputedStyle(row).order) || 0;
	const standsBefore = a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
	return orderOf(one) - orderOf(other) || (standsBefore ? -1 : 1);
}

/** Not taken out by a style, its own or one around it. The list as a whole may be hidden: that is when this is asked. */
function isDrawn(mark: HTMLElement): boolean {
	for (let at: HTMLElement | null = mark; at !== null && !at.hasAttribute("data-studio-rail"); at = at.parentElement)
		if (getComputedStyle(at).display === "none") return false;
	return true;
}

/** Tells that `row` is listed, while `mark` is in the list. */
export function useListed(mark: RefObject<HTMLElement | null>, row: ListedSession | undefined): void {
	useLayoutEffect(() => {
		const at = mark.current;
		if (at === null || row === undefined) return;
		mounted.set(at, row);
		changed();
		return () => {
			mounted.delete(at);
			changed();
		};
	}, [mark, row]);
}

/** Told on the document by a plugin whose style changed the rows' order, which nothing else says. */
const REORDERED = "tung-sidebar-reordered";

export function useListedSessions(): readonly ListedSession[] {
	return useSyncExternalStore(
		(tell) => {
			watchers.add(tell);
			document.addEventListener(REORDERED, changed);
			// It may have been told while nobody listened.
			changed();
			return () => {
				watchers.delete(tell);
				if (watchers.size === 0) document.removeEventListener(REORDERED, changed);
			};
		},
		() => shown,
	);
}
