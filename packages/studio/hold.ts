// A finger held on a creature shows its name, as a pointer does on a desktop. Sliding goes along them, name by name, and
// letting go goes to the one it is on; off the strip, nowhere. A finger that moves at once scrolls the strip.
import { type RefObject, useEffect, useState } from "react";

export type Held = { readonly id: string; readonly name: string };

const HOLD_MS = 340;
/** A finger that goes this far first is a scroll's. */
const STILL = 8;
/** How far over the strip a finger may stray. */
const STRAY = 40;

export function useHeldName(strip: RefObject<HTMLElement | null>): Held | undefined {
	const [held, setHeld] = useState<Held>();
	useEffect(() => {
		const root = strip.current;
		if (root === null) return;
		let timer = 0;
		let from: { readonly x: number; readonly y: number; readonly at: number } | undefined;
		let on: HTMLElement | undefined;
		let holding = false;
		const show = (cell: HTMLElement | undefined) => {
			on = cell;
			const { studioDocked: id, name } = cell?.dataset ?? {};
			setHeld(id === undefined || name === undefined ? undefined : { id, name });
		};
		const cellAt = (x: number, y: number) => {
			const { top } = root.getBoundingClientRect();
			if (y < top - STRAY) return undefined;
			return [...root.querySelectorAll<HTMLElement>("[data-studio-docked]")].find((each) => {
				const { left, right } = each.getBoundingClientRect();
				return x >= left && x < right;
			});
		};
		const end = () => {
			clearTimeout(timer);
			from = undefined;
			holding = false;
			show(undefined);
		};
		const down = (event: TouchEvent) => {
			end();
			const [touch] = event.touches;
			if (touch === undefined || event.touches.length > 1) return;
			const { clientX: x, clientY: y } = touch;
			from = { x, y, at: event.timeStamp };
			timer = window.setTimeout(() => {
				holding = true;
				show(cellAt(x, y));
			}, HOLD_MS);
		};
		const move = (event: TouchEvent) => {
			const [touch] = event.touches;
			if (touch === undefined || from === undefined) return;
			// By when the finger moved, not when the page got to it: a busy one learns of a swipe after its timer went off.
			const early = event.timeStamp - from.at < HOLD_MS;
			if (!holding || early) {
				if (Math.hypot(touch.clientX - from.x, touch.clientY - from.y) > STILL) end();
				return;
			}
			event.preventDefault();
			const cell = cellAt(touch.clientX, touch.clientY);
			if (cell !== on) show(cell);
		};
		const up = (event: TouchEvent) => {
			const to = holding ? on : undefined;
			// The browser's own press on what the finger came down on.
			if (holding) event.preventDefault();
			end();
			to?.click();
		};
		// A long press asks for the link's own menu.
		const menu = (event: Event) => event.preventDefault();
		root.addEventListener("touchstart", down, { passive: true });
		root.addEventListener("touchmove", move, { passive: false });
		root.addEventListener("touchend", up);
		root.addEventListener("touchcancel", end);
		root.addEventListener("contextmenu", menu);
		return () => {
			clearTimeout(timer);
			root.removeEventListener("touchstart", down);
			root.removeEventListener("touchmove", move);
			root.removeEventListener("touchend", up);
			root.removeEventListener("touchcancel", end);
			root.removeEventListener("contextmenu", menu);
		};
	}, [strip]);
	return held;
}
