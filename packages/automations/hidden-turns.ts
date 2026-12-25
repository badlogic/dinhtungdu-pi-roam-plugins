// A quiet run's whole turn takes no room in the chat: its message, the steps of its work, what is written on the way.
// Pi draws a conversation as a flat list of rows and lets a plugin draw only its own, so the rows after a quiet run's
// message are marked here, up to the next message, and a style takes their height. What it says in the end, a question
// of Pi's and a failure stay: they aren't marked, nor is the message of a run that `failed`. Marks are set before the browser paints, so nothing comes or goes. A
// visit to one of these rows (a link, a search) shows its turn as it was. Where Pi's rows look otherwise some day,
// nothing is hidden.

const ROW = "[data-row-key]";
const HIDDEN = "data-automation-hidden";
const FAILED = "data-automation-run-failed";
/** On the first of so many hidden turns that the list, which draws only so many rows, has nothing else to show. */
const EARLIER = "data-automation-earlier-here";

/** The rows of an agent's work, by how their keys begin: steps, thoughts, calls, what they made, a compaction, words. */
const WORK = /^(act|th|s|c|n|r|rn|cmp|m|a):/;

type Watched = { runs: number; readonly stop: () => void };
const watched = new Map<Element, Watched>();

/** Hides the turn that the message around `run` begins, for as long as that is drawn; one that `failed` keeps its line. */
export function hideTurn(run: Element, failed: boolean): (() => void) | undefined {
	run.toggleAttribute(FAILED, failed);
	const list = run.closest(ROW)?.parentElement;
	if (list === null || list === undefined) return undefined;
	const known = watched.get(list);
	const one = known ?? { runs: 0, stop: watch(list) };
	one.runs += 1;
	watched.set(list, one);
	mark(list);
	return () => {
		one.runs -= 1;
		if (one.runs > 0) return;
		one.stop();
		watched.delete(list);
	};
}

/** Marks again whenever a row comes or goes, or is visited: before the next paint, as observers are called. */
function watch(list: Element): () => void {
	const again = () => mark(list);
	const rows = new MutationObserver(again);
	rows.observe(list, { childList: true });
	const visits = new MutationObserver(again);
	visits.observe(list, { subtree: true, attributes: true, attributeFilter: ["data-reveal-entry"] });
	return () => {
		rows.disconnect();
		visits.disconnect();
	};
}

function mark(list: Element): void {
	const turns: { readonly quiet: boolean | undefined; readonly rows: Element[] }[] = [{ quiet: undefined, rows: [] }];
	for (const row of list.children) {
		if (row.querySelector("[data-transcript-user]") !== null)
			turns.push({ quiet: row.querySelector("[data-automation-quiet-run]") !== null, rows: [] });
		turns.at(-1)?.rows.push(row);
	}
	list.querySelector(`[${EARLIER}]`)?.removeAttribute(EARLIER);
	const visited = (rows: readonly Element[]) => rows.some((row) => row.hasAttribute("data-reveal-entry"));
	const [cut, first] = turns;
	for (const { quiet, rows } of turns) {
		if (quiet === undefined) continue;
		const hides = quiet && !visited(rows);
		for (const [at, row] of rows.entries())
			row.toggleAttribute(HIDDEN, hides && (at === 0 ? row.querySelector(`[${FAILED}]`) === null : isWork(row)));
	}
	// The list may begin amid a turn, its message not drawn: one without an answer was a quiet one's.
	if (cut !== undefined && first?.quiet === true) {
		const hides = !visited(cut.rows) && !cut.rows.some((row) => row.querySelector(FINAL) !== null);
		for (const row of cut.rows) row.toggleAttribute(HIDDEN, hides && isWork(row));
	}
	if (first?.quiet === true && drawsNoMore(list)) {
		first.rows[0]?.removeAttribute(HIDDEN);
		first.rows[0]?.setAttribute(EARLIER, "");
	}
}

const FINAL = '[data-transcript-answer="final"]';
const isWork = (row: Element) => WORK.test(row.getAttribute("data-row-key") ?? "");

/** Pi's list stops at a hundred rows, also with a screen left to fill: what is above has to be asked for then. */
function drawsNoMore(list: Element): boolean {
	return (
		list.children.length > 90 &&
		list.querySelector('[data-transcript-edge="start"]') === null &&
		list.clientHeight < (list.parentElement?.clientHeight ?? 0)
	);
}
