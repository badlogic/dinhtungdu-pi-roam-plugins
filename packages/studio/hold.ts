// A press that is held, by finger or mouse, on anything on the page: told of as it begins, as it is let go too soon and
// once it was held long enough. What it did then is all it does: lifting the finger presses nothing more, though
// something else may stand there by now. A press let go sooner is the browser's own click, as ever.

/** Long enough to be meant, and before a browser's own long press (500), which would open a menu. */
export const HOLD_MS = 450;
/** A finger rolls a little; further out than this it has left. */
const SLACK = 8;

export type Holds = {
	/** What may be held of what was pressed; `undefined`: nothing here. Asked again when the time is up. */
	readonly of: (pressed: Element) => HTMLElement | undefined;
	readonly began: (held: HTMLElement) => void;
	/** Let go, moved off or taken away before the time was up. */
	readonly left: () => void;
	readonly held: (held: HTMLElement) => void;
};

/** Watches the page for holds, until the function it answers is called. */
export function watchHolds({ of, began, left, held }: Holds): () => void {
	let drop: (() => void) | undefined;
	const down = (event: PointerEvent) => {
		// A second finger is no hold, nor is a press that asks for a menu.
		drop?.();
		if (!event.isPrimary || event.button !== 0 || event.ctrlKey || !(event.target instanceof Element)) return;
		const pressed = event.target;
		const target = of(pressed);
		if (target === undefined) return;
		const touch = event.pointerType !== "mouse";
		const press = new AbortController();
		const options = { signal: press.signal, capture: true };
		const end = () => {
			drop = undefined;
			clearTimeout(timer);
			press.abort();
		};
		drop = () => {
			end();
			left();
		};
		const timer = setTimeout(() => {
			if (!target.isConnected || of(pressed) !== target) return drop?.();
			end();
			spend(pressed, touch);
			held(target);
		}, HOLD_MS);
		const mine = (then: () => void) => (each: PointerEvent) => each.pointerId === event.pointerId && then();
		addEventListener("pointerup", mine(drop), options);
		addEventListener("pointercancel", mine(drop), options);
		addEventListener("blur", drop, { signal: press.signal });
		addEventListener(
			"pointermove",
			(each) => {
				const { left, right, top, bottom } = target.getBoundingClientRect();
				const { clientX: x, clientY: y } = each;
				const on = x > left - SLACK && x < right + SLACK && y > top - SLACK && y < bottom + SLACK;
				if (each.pointerId === event.pointerId && !on) drop?.();
			},
			options,
		);
		if (touch) {
			// Neither the page's own long press nor the browser's begins beside this one.
			addEventListener("touchstart", (each) => each.stopPropagation(), options);
			addEventListener("contextmenu", stop, options);
		} else addEventListener("contextmenu", drop, options);
		began(target);
	};
	addEventListener("pointerdown", down, true);
	return () => {
		removeEventListener("pointerdown", down, true);
		drop?.();
	};
}

const stop = (event: Event) => {
	event.preventDefault();
	event.stopImmediatePropagation();
};

/** The press did what it is for: until the next one, nothing comes of lifting it. It outlives whoever watched. */
function spend(pressed: Element, touch: boolean): void {
	const spent = new AbortController();
	const options = { signal: spent.signal, capture: true };
	addEventListener("pointerdown", () => spent.abort(), options);
	// A key's click has no presses to count.
	addEventListener("click", (event) => event.detail > 0 && stop(event), options);
	if (!touch) return;
	addEventListener("contextmenu", stop, options);
	// On what was pressed: taken off the page, its events reach nobody else.
	pressed.addEventListener("touchend", (event) => event.cancelable && event.preventDefault(), {
		signal: spent.signal,
		passive: false,
	});
}
