// The quiet lines of a conversation: a line is quiet when it carries `data-quiet-line`, whoever draws it (`quiet.tsx`,
// or a plugin its own). As long as Pi's Detail level is low its row takes no room, but for one that is visited and for
// what a session was begun with; at a high one two or more in a row are one line until it is pressed. Read from the rows
// on the page, as nothing else knows what every plugin drew in them, and settled before the page is painted.

/** A row of the conversation, as far as it matters here. */
export type RowSeen = {
	/** The entry it shows, or what else names it; the same as long as it is there. */
	readonly key: string;
	/** `line`: a quiet one; `none`: there is nothing of it to see. */
	readonly kind: "line" | "none" | "other";
	/** Unfolded by itself: somebody reads it. */
	readonly open: boolean;
};

export type Run = {
	/** The indexes of its first and its last row. */
	readonly from: number;
	readonly to: number;
	/** How many lines it is; not what isn't seen between them. */
	readonly count: number;
	readonly shown: boolean;
};

/**
 * The runs of two lines and more. `shown`: the keys of the lines of a run a person unfolded; one that comes to such a
 * run stands in it. One read by itself while its run is folded is left out of it, so that nothing is folded over it.
 */
export function runsOf(rows: readonly RowSeen[], shown: ReadonlySet<string>): readonly Run[] {
	const runs: Run[] = [];
	let lines: number[] = [];
	const end = () => {
		const unfolded = lines.some((at) => shown.has(rows[at]?.key ?? ""));
		let part: number[] = [];
		const close = () => {
			const [from, to] = [part[0], part.at(-1)];
			if (from !== undefined && to !== undefined && part.length > 1)
				runs.push({ from, to, count: part.length, shown: unfolded });
			part = [];
		};
		for (const at of lines) {
			if (rows[at]?.open === true && !unfolded) close();
			else part.push(at);
		}
		close();
		lines = [];
	};
	for (const [at, { kind }] of rows.entries()) {
		if (kind === "line") lines.push(at);
		else if (kind === "other") end();
	}
	end();
	return runs;
}

/**
 * The rows that take no room, by index: every quiet line but one that `stays`, and none at all where nothing else is
 * there to see.
 */
export function awayOf(rows: readonly (Pick<RowSeen, "kind"> & { readonly stays: boolean })[]): ReadonlySet<number> {
	const away = new Set<number>();
	for (const [at, { kind, stays }] of rows.entries()) if (kind === "line" && !stays) away.add(at);
	return rows.some(({ kind }, at) => kind !== "none" && !away.has(at)) ? away : new Set();
}

/** What stands for a run over its first row. */
export type Shown = {
	readonly key: string;
	readonly place: HTMLElement;
	readonly count: number;
	readonly time: string;
	readonly shown: boolean;
	readonly press: () => void;
};

const LINE = "[data-quiet-line]";
const AWAY = "data-studio-no-room";
const TUCKED = "data-studio-tucked";
const IN_RUN = "data-studio-in-run";
const PLACE = "data-studio-run";

/** One conversation's rows on the page, and the runs in them. */
type Watch = {
	readonly rows: HTMLElement;
	readonly name: string;
	readonly changes: MutationObserver;
	runs: readonly Shown[];
};
const watches = new Map<HTMLElement, Watch>();
const NONE: ReadonlySet<number> = new Set();
/** The lines of the runs unfolded, by conversation and entry, as long as the page is open. */
const unfolded = new Set<string>();
/** The entries a jump has unfolded already: folded again they stay so. */
const jumped = new Set<string>();

let quiet = false;
/** Whether quiet lines take room at all, by Pi's Detail level. */
export function setQuiet(now: boolean): void {
	quiet = now;
	for (const watch of watches.values()) settle(watch);
}

let all: readonly Shown[] = [];
const listeners = new Set<() => void>();
export const runsShown = (): readonly Shown[] => all;
export function onRuns(tell: () => void): () => void {
	listeners.add(tell);
	return () => listeners.delete(tell);
}

/** The conversation `element` is in, for what is kept by its entries. */
export function threadOf(element: Element): string {
	const at = element.closest<HTMLElement>("[data-transcript]");
	const session = element.closest<HTMLElement>("[data-coding-session], [data-transcript-session]")?.dataset;
	return `${session?.codingSession ?? session?.transcriptSession ?? ""}/${at?.dataset.transcript ?? ""}`;
}

/** Looks after the rows of the conversation `line` is in, from now on. */
export function watchRuns(line: Element): void {
	const rows = line.closest<HTMLElement>("[data-scroll-anchor]")?.parentElement;
	if (!rows) return;
	const known = watches.get(rows);
	if (known !== undefined) {
		settle(known);
		return;
	}
	for (const gone of watches.values()) {
		if (gone.rows.isConnected) continue;
		gone.changes.disconnect();
		watches.delete(gone.rows);
	}
	// After whoever else hears of the change and hides rows for it, and still before the page is painted.
	const soon = () => queueMicrotask(() => watches.has(rows) && settle(watch));
	const changes = new MutationObserver(soon);
	const watch: Watch = { rows, name: threadOf(rows), changes, runs: [] };
	watches.set(rows, watch);
	// Its rows come and go, one is jumped to, a line in one is unfolded, or is none any more as what it tells of failed.
	changes.observe(rows, { childList: true });
	changes.observe(rows, {
		attributes: true,
		subtree: true,
		attributeFilter: ["aria-expanded", "data-reveal-entry", "data-quiet-line"],
	});
	settle(watch);
	soon();
}

/** Studio is off again: nothing is looked after any more. */
export function leaveRuns(): void {
	for (const { changes } of watches.values()) changes.disconnect();
	watches.clear();
	all = [];
}

function kindOf(row: HTMLElement): RowSeen["kind"] {
	// Nothing is drawn in it, or a plugin has taken its room, as the automations do of a run that brought nothing.
	if (![...row.children].some((child) => !child.hasAttribute(PLACE))) return "none";
	if (row.querySelector("[data-transcript-edge]") !== null) return "none";
	if (!row.hasAttribute(AWAY) && getComputedStyle(row).contentVisibility === "hidden") return "none";
	return row.querySelector(LINE) === null ? "other" : "line";
}

const press = (line: Element | null, expanded: "true" | "false") =>
	line?.querySelector<HTMLElement>(`[aria-expanded="${expanded}"]`)?.click();

function settle({ rows, name, runs: before }: Watch): void {
	const elements = [...rows.children] as HTMLElement[];
	const idOf = (row: HTMLElement) => `${name}:${row.dataset.scrollAnchor}`;
	for (const row of elements) {
		const id = idOf(row);
		if (row.dataset.revealEntry === undefined) {
			jumped.delete(id);
			continue;
		}
		if (jumped.has(id)) continue;
		jumped.add(id);
		const line = row.querySelector(LINE);
		if (line === null) continue;
		if (row.hasAttribute(TUCKED)) unfolded.add(id);
		press(line, "false");
	}
	const seen = elements.map(
		(row): RowSeen => ({
			key: idOf(row),
			kind: kindOf(row),
			open: row.querySelector(`${LINE} [aria-expanded="true"]`) !== null,
		}),
	);
	// What a session was begun with is reachable at its top.
	const begins = rows.querySelector('[data-transcript-edge="start"]') !== null;
	const first = begins ? seen.findIndex(({ kind }) => kind !== "none") : -1;
	const away = quiet
		? awayOf(
				elements.map((row, at) => ({
					kind: seen[at]?.kind ?? "none",
					stays:
						at === first ||
						row.dataset.revealEntry !== undefined ||
						row.querySelector<HTMLElement>(LINE)?.dataset.quietLine === "stays",
				})),
			)
		: NONE;
	for (const [at, row] of elements.entries()) row.toggleAttribute(AWAY, away.has(at));
	const runs = quiet ? [] : runsOf(seen, unfolded);
	const inRun = new Map<HTMLElement, Run>();
	for (const run of runs) for (const row of elements.slice(run.from, run.to + 1)) inRun.set(row, run);
	for (const row of elements) {
		row.toggleAttribute(TUCKED, inRun.get(row)?.shown === false);
		row.toggleAttribute(IN_RUN, inRun.get(row)?.shown === true);
	}
	const next = runs.map((run): Shown => {
		const members = elements.slice(run.from, run.to + 1);
		const lines = members.filter((_, at) => seen[run.from + at]?.kind === "line");
		const first = members[0] as HTMLElement;
		const time = members
			.findLast((row) => row.querySelector("time")?.textContent)
			?.querySelector("time")?.textContent;
		// What a run says stands in its first row, over what React draws there and never touches.
		let place = first.querySelector<HTMLElement>(`:scope > [${PLACE}]`);
		if (place === null) {
			place = document.createElement("div");
			place.setAttribute(PLACE, "");
			first.prepend(place);
		}
		const ids = lines.map(idOf);
		// A new line unfolds with the run it comes to.
		if (run.shown) for (const id of ids) unfolded.add(id);
		return {
			key: idOf(first),
			place,
			count: run.count,
			time: time ?? "",
			shown: run.shown,
			press: () => {
				for (const id of ids) {
					if (run.shown) unfolded.delete(id);
					else unfolded.add(id);
				}
				if (run.shown) for (const line of lines) press(line.querySelector(LINE), "true");
				const watch = watches.get(rows);
				if (watch !== undefined) settle(watch);
			},
		};
	});
	const kept = new Set(next.map(({ place }) => place));
	const same =
		next.length === before.length &&
		next.every((run, at) => {
			const old = before[at];
			return old?.place === run.place && old.count === run.count && old.time === run.time && old.shown === run.shown;
		});
	const watch = watches.get(rows);
	if (watch === undefined) return;
	// Its press closes over its lines: the new ones are said even where it looks the same.
	watch.runs = next;
	if (same && next.length === 0) return;
	all = [...watches.values()].flatMap(({ runs }) => runs);
	for (const tell of listeners) tell();
	for (const row of elements)
		for (const place of row.querySelectorAll(`:scope > [${PLACE}]`))
			if (!kept.has(place as HTMLElement)) place.remove();
}
