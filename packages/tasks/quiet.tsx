// What the project says to a session's agent, and what the agent does about it, takes no room in the chat: its message,
// the steps after it, what is written on the way. Its answer stands there as any other, and so do a card of new work, a
// question and pictures. How much shows is Pi's own Detail level: at 1 and 2 this, at 3 and 4 all of it, as Pi draws it.
//
// Pi draws a conversation as a flat list of rows and lets a plugin draw only its own, so the rows after our message are
// marked here, up to the next message, and a style takes their height (`work.module.css`). Marks are set before the
// browser paints: nothing comes or goes. Where Pi's rows look otherwise some day, nothing is hidden.
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { DetailLevel } from "./detail.ts";

/** Whether the person has Pi show all there is. */
export const useAll = (): boolean => usePreference(DetailLevel)[0] >= 3;

const ROW = "[data-row-key]";
const HIDDEN = "data-tung-hidden";
/** Nothing else is there to read, so its line shows. */
const ALONE = "data-tung-alone";
const OURS = "[data-tung-quiet]";
/** What stands in a hidden turn: what it says in the end, work it began, and pictures of what is done. */
const STANDS = '[data-transcript-answer="final"], [data-tung-started], [data-tung-pictures]';
/** The rows of an agent's work, by how their keys begin: steps, thoughts, calls, what they made, a compaction, words. */
const WORK = /^(act|th|s|c|n|r|rn|cmp|m|a):/;

/**
 * Around what one of our messages draws. `turn`: also what the agent does about it is hidden, not the message alone.
 * `shows`: it has something for the person in it, and stands.
 */
export function Quiet({
	turn,
	shows,
	children,
}: {
	readonly turn: boolean;
	readonly shows: boolean;
	readonly children: ReactNode;
}) {
	const all = useAll();
	const root = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const list = root.current?.closest(ROW)?.parentElement;
		if (all || !list) return;
		return look(list);
	}, [all]);
	// What it has for the person may come and go, as a question that is answered: settled in the same frame.
	useLayoutEffect(() => {
		const list = root.current?.closest(ROW)?.parentElement;
		if (list && shows !== undefined) watched.get(list)?.mark();
	}, [shows]);
	return (
		<div data-tung-quiet={turn ? "turn" : "message"} data-tung-shows={shows ? "" : undefined} ref={root}>
			{children}
		</div>
	);
}

type Watched = { held: number; readonly mark: () => void; readonly stop: () => void };
const watched = new Map<Element, Watched>();

/** Keeps the rows of `list` marked as long as one of ours is drawn in it. */
function look(list: Element): () => void {
	const known = watched.get(list);
	const one = known ?? watch(list);
	one.held += 1;
	watched.set(list, one);
	one.mark();
	return () => {
		one.held -= 1;
		if (one.held > 0) return one.mark();
		one.stop();
		watched.delete(list);
		for (const row of list.children) {
			row.removeAttribute(HIDDEN);
			row.removeAttribute(ALONE);
		}
	};
}

function watch(list: Element): Watched {
	let alone = false;
	const mark = () => {
		alone = marked(list, alone);
	};
	const rows = new MutationObserver(mark);
	rows.observe(list, { childList: true });
	// A row that is visited (a link, a search) shows its turn as it was.
	const visits = new MutationObserver(mark);
	visits.observe(list, { subtree: true, attributes: true, attributeFilter: ["data-reveal-entry"] });
	return {
		held: 0,
		mark,
		stop: () => {
			rows.disconnect();
			visits.disconnect();
		},
	};
}

/** Marks what is hidden, and answers whether our lines show as there is nothing else: once so, it stays. */
function marked(list: Element, alone: boolean): boolean {
	const all = [...list.children];
	const hidden = new Set<Element>();
	const ours: Element[] = [];
	let turn: Element[] = [];
	let kind: string | null | undefined;
	let cut: Element[] | undefined;
	const settle = () => {
		if (kind !== null && kind !== undefined && !turn.some((row) => row.hasAttribute("data-reveal-entry"))) {
			const [message, ...rest] = turn;
			if (message !== undefined) {
				ours.push(message);
				if (message.querySelector("[data-tung-shows]") === null) hidden.add(message);
			}
			if (kind === "turn") for (const row of rest) if (isWork(row)) hidden.add(row);
		}
		turn = [];
	};
	for (const row of all) {
		if (row.querySelector("[data-transcript-user]") !== null) {
			if (kind === undefined) cut ??= turn;
			settle();
			kind = row.querySelector(OURS)?.getAttribute("data-tung-quiet") ?? null;
		}
		turn.push(row);
	}
	settle();
	// The list may begin amid a turn, its message not drawn: one without an answer was no person's.
	const first = ours[0];
	if (
		cut !== undefined &&
		first !== undefined &&
		all[cut.length] === first &&
		!cut.some((row) => row.querySelector(STANDS))
	)
		for (const row of cut) if (isWork(row)) hidden.add(row);
	// Pi's list stops at a hundred rows, also with a screen left to fill: hidden ones must not be all there is.
	const nothing =
		ours.length > 0 &&
		all.every(
			(row) =>
				row.getAttribute("data-row-key") === "edge" || (hidden.has(row) && row.querySelector(STANDS) === null),
		);
	const full = all.length > 90 && list.clientHeight < (list.parentElement?.clientHeight ?? 0);
	const now = alone || (nothing && full);
	for (const row of all) {
		const line = now && ours.includes(row);
		row.toggleAttribute(HIDDEN, hidden.has(row) && !line);
		row.toggleAttribute(ALONE, line);
	}
	return now;
}

const isWork = (row: Element) => WORK.test(row.getAttribute("data-row-key") ?? "");
