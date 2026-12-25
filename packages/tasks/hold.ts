// A hold on a project's row in the sidebar, by a finger or a mouse: it opens before the finger lifts, and lifting it
// opens nothing more. A press that moves is a scroll or a drag, as ever. The row is Pi's, so the press is followed on
// the page. A finger's long press is Pi's own wherever the screen is wide enough for its menu (which has the way to the
// conversation in words) and for dragging a row. On a phone Pi has none, so there it is a hold, and the browser's own answers
// to it (a link's menu, a drag begun without moving) give way.

/** How long a press is held until it opens (ms). */
const HOLD = 450;
/** When a held row shows it: a tap is over by then. */
const SIGN = 120;
/** How far a press may stray (px). A hand trembles more on glass; a mouse drags from about 4 on. */
const STRAY = { finger: 10, mouse: 4 };

const HELD = "data-tung-held";

/** Where Pi has a sheet in place of a row's menu, and no long press: its own bound of a phone's layout. */
const PHONE = "(width < 48rem)";

/** The rows that take a hold: places, not the sessions in them. */
const ROW = "a[data-coding-row]";
const rowAt = (target: EventTarget | null): HTMLAnchorElement | null => {
	const row = target instanceof Element ? target.closest<HTMLAnchorElement>(ROW) : null;
	return row?.closest<HTMLElement>("[data-coding-item]")?.dataset.codingItemOf === "place" ? row : null;
};

/** The held row presses in a little, and has the fill it has when it is open. One that is open already only fills: a
 * theme may draw it as a card, and a smaller box in that would be two. */
export const HOLD_STYLE = `
	@media ${PHONE} {
		[data-coding-item-of="place"] ${ROW} { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }
	}
	:has(> [${HELD}]) {
		background: var(--semantic-color-background-fill-ghost-neutral-active) !important;
		transition: scale ${HOLD - SIGN}ms ease-out, background-color ${SIGN}ms ease-out;
	}
	@media (prefers-reduced-motion: no-preference) {
		:has(> [${HELD}]:not([data-active])) { scale: 0.97; }
	}
`;

type Press = {
	readonly id: number;
	readonly row: HTMLAnchorElement;
	readonly finger: boolean;
	readonly x: number;
	readonly y: number;
	readonly timers: readonly ReturnType<typeof setTimeout>[];
	/** It has been held long enough: what follows of it is nobody's. */
	opened: boolean;
};

/** Has a hold on a project's row call `open` with its workspace's id, until called back. */
export function followHolds(open: (workspace: string, row: HTMLAnchorElement) => void): () => void {
	let press: Press | undefined;
	/** The click of a mouse let go after a hold is still to come. */
	let spent = false;
	/** Ends what waits for the finger of the last hold to lift. */
	let lifting: AbortController | undefined;

	const end = () => {
		if (press === undefined) return;
		for (const timer of press.timers) clearTimeout(timer);
		press.row.removeAttribute(HELD);
		press = undefined;
	};
	const held = () => {
		const now = press;
		const workspace = now?.row.dataset.codingRow;
		if (now === undefined || workspace === undefined) return;
		now.opened = true;
		spent = true;
		now.row.removeAttribute(HELD);
		if (now.finger) {
			// A click after it would open the row too. The finger's events go to the row wherever it lifts.
			lifting = new AbortController();
			now.row.addEventListener("touchend", prevented, { passive: false, signal: lifting.signal });
			navigator.vibrate?.(10);
		}
		open(workspace, now.row);
	};
	const down = (event: PointerEvent) => {
		// A second finger: no hold.
		end();
		if (!event.isPrimary) return;
		spent = false;
		lifting?.abort();
		if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
		const finger = event.pointerType !== "mouse";
		if (finger && !matchMedia(PHONE).matches) return;
		const row = rowAt(event.target);
		if (row === null) return;
		press = {
			id: event.pointerId,
			row,
			finger,
			x: event.clientX,
			y: event.clientY,
			timers: [setTimeout(() => row.setAttribute(HELD, ""), SIGN), setTimeout(held, HOLD)],
			opened: false,
		};
	};
	const move = (event: PointerEvent) => {
		if (press === undefined || press.opened || event.pointerId !== press.id) return;
		const far = Math.hypot(event.clientX - press.x, event.clientY - press.y);
		if (far > (press.finger ? STRAY.finger : STRAY.mouse)) end();
	};
	const up = (event: PointerEvent) => {
		if (event.pointerId === press?.id) end();
	};
	const drag = (event: DragEvent) => {
		if (press === undefined) return;
		// A phone begins a drag for a finger that rests, a mouse one for moving. After a hold there is none.
		if (press.finger || press.opened) stopped(event);
		else end();
	};
	const menu = (event: MouseEvent) => {
		if (press !== undefined && (press.finger || press.opened)) stopped(event);
	};
	const click = (event: MouseEvent) => {
		// One with no presses to count is a key's, or a program's.
		if (!spent || event.detail === 0) return;
		spent = false;
		stopped(event);
	};
	const listening = new AbortController();
	const all = { capture: true, signal: listening.signal };
	window.addEventListener("pointerdown", down, all);
	window.addEventListener("pointermove", move, all);
	window.addEventListener("pointerup", up, all);
	window.addEventListener("pointercancel", up, all);
	window.addEventListener("dragstart", drag, all);
	window.addEventListener("contextmenu", menu, all);
	window.addEventListener("click", click, all);
	return () => {
		listening.abort();
		end();
	};
}

const prevented = (event: Event) => event.preventDefault();

function stopped(event: Event): void {
	event.preventDefault();
	event.stopImmediatePropagation();
}
