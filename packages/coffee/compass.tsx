// The extraction compass: sour to bitter across, weak to strong up. A cup is a point on it; a bean's cups in order are
// its walk to the middle. Pressed or dragged, it sets the point (Taste); otherwise it only draws (the Bean page, a cup).
import { type PointerEvent, useRef } from "react";
import { pointOf } from "./advice.ts";
import styles from "./coffee.module.css";
import type { Brew } from "./contract.ts";

/** The dashed middle, as the advice's "keep it". */
const MIDDLE = 0.22;
/** SVG units: the compass is a circle of radius R in a square of 2 × (R + M). */
const R = 100;
const M = 22;

const at = (x: number, y: number) => ({ cx: x * R, cy: -y * R });

export function Compass({
	point,
	onPick,
	onSettle,
	cups = [],
	label,
}: {
	/** The cup being tasted, or the one shown. */
	readonly point?: { x: number; y: number };
	readonly onPick?: (point: { x: number; y: number }) => void;
	/** The point where the finger was lifted: what depends on where it landed waits for this, not for the drag. */
	readonly onSettle?: (point: { x: number; y: number }) => void;
	/** Earlier cups, oldest first: drawn as the walk, each with its grind. */
	readonly cups?: readonly Brew[];
	readonly label?: string;
}) {
	const last = useRef<{ x: number; y: number }>(undefined);
	const pick = (event: PointerEvent<SVGSVGElement>) => {
		if (onPick === undefined) return;
		const box = event.currentTarget.getBoundingClientRect();
		const scale = (2 * (R + M)) / box.width;
		let x = ((event.clientX - box.left) * scale - (R + M)) / R;
		let y = -((event.clientY - box.top) * scale - (R + M)) / R;
		const far = Math.hypot(x, y);
		if (far > 1) {
			x /= far;
			y /= far;
		}
		last.current = { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
		onPick(last.current);
	};
	const walk = cups.map((cup) => ({ cup, ...pointOf(cup) })).filter((each) => each.known);
	const path = walk.map(({ x, y }) => `${at(x, y).cx},${at(x, y).cy}`).join(" ");
	return (
		<svg
			aria-label={label ?? "Extraction compass"}
			className={styles.compass}
			data-picks={onPick === undefined ? undefined : ""}
			onPointerDown={(event) => {
				if (onPick === undefined) return;
				// A drag keeps its finger; a pointer the page made up can't be captured, and needn't be.
				try {
					event.currentTarget.setPointerCapture(event.pointerId);
				} catch {}
				pick(event);
			}}
			onPointerMove={(event) => event.buttons > 0 && pick(event)}
			onPointerUp={() => last.current !== undefined && onSettle?.(last.current)}
			onPointerCancel={() => last.current !== undefined && onSettle?.(last.current)}
			role={onPick === undefined ? "img" : "slider"}
			viewBox={`${-(R + M)} ${-(R + M)} ${2 * (R + M)} ${2 * (R + M)}`}
		>
			<circle className={styles.compassFace} r={R} />
			<circle className={styles.compassRing} r={R / 2} />
			<line className={styles.compassRing} x1={-R} x2={R} y1={0} y2={0} />
			<line className={styles.compassRing} x1={0} x2={0} y1={-R} y2={R} />
			<circle className={styles.compassMiddle} r={MIDDLE * R} />
			<text className={styles.compassWord} textAnchor="start" x={-R - 14} y={-6}>
				SOUR
			</text>
			<text className={styles.compassWord} textAnchor="end" x={R + 14} y={-6}>
				BITTER
			</text>
			<text className={styles.compassWord} textAnchor="middle" x={0} y={-R - 8}>
				STRONG
			</text>
			<text className={styles.compassWord} textAnchor="middle" x={0} y={R + 16}>
				WEAK
			</text>
			<text className={styles.compassHint} textAnchor="middle" x={-R * 0.55} y={R * 0.62}>
				under
			</text>
			<text className={styles.compassHint} textAnchor="middle" x={R * 0.55} y={R * 0.62}>
				over
			</text>
			{walk.length > 1 ? <polyline className={styles.compassWalk} points={path} /> : null}
			{walk.map(({ cup, x, y }, index) => (
				<g key={cup.id} opacity={0.35 + (0.65 * (index + 1)) / walk.length}>
					<circle className={styles.compassCup} {...at(x, y)} r={5} />
					{cup.grind === "" ? null : (
						<text className={styles.compassGrind} x={at(x, y).cx + 8} y={at(x, y).cy - 6}>
							{cup.grind}
						</text>
					)}
				</g>
			))}
			{point === undefined ? null : (
				<g>
					<circle className={styles.compassHalo} {...at(point.x, point.y)} r={16} />
					<circle className={styles.compassPoint} {...at(point.x, point.y)} r={8} />
				</g>
			)}
		</svg>
	);
}

/** Where a point is, in words: "sour, a little weak". */
export function wordsOf({ x, y }: { x: number; y: number }): string {
	if (Math.hypot(x, y) < MIDDLE) return "in the middle";
	const how = (value: number) => (Math.abs(value) > 0.55 ? "" : "a little ");
	const across = Math.abs(x) < 0.15 ? "" : `${how(x)}${x < 0 ? "sour" : "bitter"}`;
	const up = Math.abs(y) < 0.15 ? "" : `${how(y)}${y < 0 ? "weak" : "strong"}`;
	return [across, up].filter(Boolean).join(", ");
}
