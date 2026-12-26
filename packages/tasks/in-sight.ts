// What a press unfolds in a conversation stays in sight, on every browser. The same file in packages/automations,
// packages/studio, packages/tasks.

/** How far under the list's upper edge the line of a long text stands, clear of where rows fade out. */
const HEAD = 40;

/**
 * Brings `unfolded`, a line and the text just unfolded under it, in sight: all of it where there is room, else from its
 * line on. At its end a conversation goes along with what grows there, and in Safari it stands on its end, so either
 * would push the line just pressed out of sight: a few pixels up, and it stays, as when a person scrolls up.
 */
export function bringInSight(unfolded: HTMLElement): void {
	const list = unfolded.closest<HTMLElement>("[data-transcript-scroller]");
	if (list === null) return;
	const [seen, whole] = [list.getBoundingClientRect(), unfolded.getBoundingClientRect()];
	const under = whole.bottom - seen.bottom;
	const room = whole.top - seen.top - HEAD;
	if (room >= 0 && under <= 0) return;
	const to = list.scrollTop + (room < 0 ? room : Math.min(under, room));
	// Pi hears of both at once: by the time the browser tells, it has gone along to the end.
	for (const top of [to + 3, to]) {
		list.scrollTop = top;
		list.dispatchEvent(new Event("scroll"));
	}
}
