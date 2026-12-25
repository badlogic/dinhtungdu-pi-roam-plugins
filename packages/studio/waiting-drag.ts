// A row of a short list, dragged up or down by its handle, by finger or mouse: the others make room as it goes.
import { type PointerEvent, useRef, useState } from "react";

export type Drag = {
	readonly id: number;
	/** How far it is from its place, and which place it is over. */
	readonly by: number;
	readonly to: number;
	/** The height of a row: what the others move by. */
	readonly row: number;
};

/** The drag under way, and what the handle of the row at `at` does. `drop` has the place it was let go over. */
export function useDrag(count: number, drop: (id: number, to: number) => void) {
	const [drag, setDrag] = useState<Drag>();
	// Read as it happens, not as last drawn: a quick one is let go before its last move is.
	const held = useRef<{ readonly y: number; readonly pointer: number; readonly row: number }>(undefined);
	const handle = (id: number, at: number) => {
		const dragged = (event: PointerEvent): Drag | undefined => {
			if (held.current?.pointer !== event.pointerId) return undefined;
			const { y, row } = held.current;
			const by = Math.max(-at * row, Math.min((count - 1 - at) * row, event.clientY - y));
			return { id, by, row, to: at + Math.round(by / row) };
		};
		const end = () => {
			held.current = undefined;
			setDrag(undefined);
		};
		return {
			onPointerDown: (event: PointerEvent<HTMLElement>) => {
				if (event.button !== 0 || !event.isPrimary || count < 2) return;
				const row = event.currentTarget.closest("li")?.getBoundingClientRect().height ?? 1;
				event.currentTarget.setPointerCapture(event.pointerId);
				held.current = { y: event.clientY, pointer: event.pointerId, row };
				setDrag({ id, by: 0, to: at, row });
			},
			onPointerMove: (event: PointerEvent) => {
				const now = dragged(event);
				if (now !== undefined) setDrag(now);
			},
			onPointerUp: (event: PointerEvent) => {
				const now = dragged(event);
				if (now === undefined) return;
				end();
				if (now.to !== at) drop(id, now.to);
			},
			onPointerCancel: end,
		};
	};
	/** How far the row at `at` stands from its place, in px. */
	const shift = (id: number, at: number, start: number): number => {
		if (drag === undefined) return 0;
		if (drag.id === id) return drag.by;
		if (at > start && at <= drag.to) return -drag.row;
		return at < start && at >= drag.to ? drag.row : 0;
	};
	return { drag, handle, shift };
}
