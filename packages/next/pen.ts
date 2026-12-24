// The arrow as a felt pen draws it, from one point of the page to another. Pure: the same two points always give the
// same arrow, so it stays still as the page draws it again.

export type Point = { readonly x: number; readonly y: number };
export type Box = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number };

/** The arrow's two strokes, as a hand makes them: the shaft, then the head in one go. */
export type Arrow = { readonly shaft: string; readonly head: string };

/** Farther than this no hand draws an arrow, it only points from nearby; nearer than that it swings out. */
const LONGEST = 420;
const NEARBY = 120;
const SHORTEST = 46;
/** How far from what it points at the tip stops. */
const GAP = 5;

/** Where an arrow from `from` meets `target`, in a window `width` wide: the nearest edge, not its corners. */
export function tipAt(target: Box, from: Point | undefined, width: number): Point {
	const inset = Math.min(22, (target.right - target.left) / 2);
	const within = (x: number) => Math.min(Math.max(x, target.left + inset), target.right - inset);
	const middle = (target.top + target.bottom) / 2;
	if (from === undefined) {
		// From nowhere: out of the margin beside it, where nothing is written, else from above.
		if (target.left > 90) return { x: target.left - GAP, y: middle };
		if (width - target.right > 90) return { x: target.right + GAP, y: middle };
		return { x: within(target.right - 60), y: target.top - GAP };
	}
	if (from.y < target.top) return { x: within(from.x + 34), y: target.top - GAP };
	if (from.y > target.bottom) return { x: within(from.x), y: target.bottom + GAP };
	return from.x < target.left ? { x: target.left - GAP, y: middle } : { x: target.right + GAP, y: middle };
}

/** Where an arrow to `tip` at `target` starts when it comes from `from`, or from nowhere. */
export function startOf(tip: Point, target: Box, from: Point | undefined, width: number): Point {
	if (from !== undefined) {
		const [dx, dy] = [from.x - tip.x, from.y - tip.y];
		const far = Math.hypot(dx, dy);
		if (far > LONGEST) return { x: tip.x + (dx / far) * NEARBY, y: tip.y + (dy / far) * NEARBY };
		if (far >= SHORTEST) return from;
	}
	// A swing of its own, away from what it points at and inside the window.
	const beside = tip.y > target.top && tip.y < target.bottom;
	const out = tip.x > (target.left + target.right) / 2 ? 1 : -1;
	if (beside) return { x: tip.x + out * 62, y: tip.y - 40 };
	const up = tip.y <= target.top ? -1 : 1;
	return { x: tip.x + (tip.x > width / 2 ? -34 : 34), y: tip.y + up * 50 };
}

/** The arrow from `from` to `to`. */
export function arrowOf(from: Point, to: Point): Arrow {
	const [dx, dy] = [to.x - from.x, to.y - from.y];
	const length = Math.hypot(dx, dy) || 1;
	const along = { x: dx / length, y: dy / length };
	// The side the hand swings out to: over the top, whichever way it goes.
	const side = dx >= 0 ? 1 : -1;
	const out = { x: along.y * side, y: -along.x * side };
	const at = (part: number, off: number): Point => ({
		x: from.x + dx * part + out.x * off,
		y: from.y + dy * part + out.y * off,
	});
	const bow = Math.min(30, length * 0.2);
	// Bent most past its middle, so it comes down on the tip.
	const [first, second] = [at(0.32, bow * 0.7), at(0.74, bow * 1.15)];
	// The way it comes in is the way the head opens.
	const inward = Math.atan2(to.y - second.y, to.x - second.x);
	const wing = Math.min(15, Math.max(10, length * 0.13));
	const barb = (angle: number, reach: number): Point => ({
		x: to.x - Math.cos(inward + angle) * reach,
		y: to.y - Math.sin(inward + angle) * reach,
	});
	// Drawn in one go, not evenly: one wing longer and a little bent.
	const [left, right] = [barb(0.62, wing * 1.12), barb(-0.5, wing)];
	const bent = { x: (left.x + to.x) / 2 + along.x * 1.6, y: (left.y + to.y) / 2 + along.y * 1.6 };
	return {
		shaft: `M${p(from)}C${p(first)} ${p(second)} ${p(to)}`,
		head: `M${p(left)}Q${p(bent)} ${p(to)}L${p(right)}`,
	};
}

const p = ({ x, y }: Point) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;
