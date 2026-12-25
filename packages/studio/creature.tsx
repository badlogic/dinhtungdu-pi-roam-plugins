// A creature on the page, and the tile it lives in. Asleep it is grey with its eyes shut; working it walks; wanting the
// person it stands lit on its own colour. The state is said in words by whoever places it: a creature is decoration.
import { type CSSProperties, useRef } from "react";
import type { SessionFaceProps } from "./contract.web.ts";
import styles from "./creature.module.css";
import { creatureOf } from "./creature.ts";
import { type Stand, useStand } from "./flight.tsx";

export type Mood = "asleep" | "working" | "wants" | "failed";

export function Creature({ id, mood }: { readonly id: string; readonly mood: Mood }) {
	const { body, eyes, lids, steps } = creatureOf(id);
	return (
		<svg
			aria-hidden="true"
			className={styles.creature}
			data-mood={mood}
			shapeRendering="crispEdges"
			viewBox="0 0 8 8"
		>
			<g className={styles.figure}>
				<path d={body} />
				{mood === "asleep" ? <path d={eyes} /> : null}
				<path className={styles.lids} d={lids} />
				<path className={styles.first} d={steps[0]} />
				<path className={styles.second} d={steps[1]} />
			</g>
		</svg>
	);
}

/** Where a session's creature will be: its tile, and a plus of its own pixels. */
export function EmptyTile() {
	return (
		<span aria-hidden="true" className={`${styles.tile} ${styles.empty}`} data-studio-empty="">
			<svg aria-hidden="true" shapeRendering="crispEdges" viewBox="0 0 5 5">
				<path d="M2 0h1v2h2v1H3v2H2V3H0V2h2z" />
			</svg>
		</span>
	);
}

/** Work that has no session yet: a creature still in its egg. */
export function EggTile({ size }: { readonly size: number }) {
	const style: CSSProperties & Record<`--${string}`, string> = { "--size": `${size}px` };
	return (
		<span aria-hidden="true" className={`${styles.tile} ${styles.egg}`} data-studio-egg="" style={style}>
			<svg aria-hidden="true" className={styles.creature} shapeRendering="crispEdges" viewBox="0 0 8 8">
				<path d="M3 0h2v1h1v1h1v2h1v2H7v1H6v1H2V7H1V6H0V4h1V2h1V1h1z" />
				<path className={styles.spots} d="M4 2h1v1H4zM2 4h1v1H2zM5 5h1v1H5z" />
			</svg>
		</span>
	);
}

/** What Studio gives other plugins (`contract.web.ts`). */
export function Face({ session, mood, size = 24 }: SessionFaceProps) {
	return session === null ? <EggTile size={size} /> : <CreatureTile id={session} mood={mood} size={size} />;
}

/**
 * `size` is the creature's, in pixels: a multiple of 8 keeps its pixels whole. The tile is that and its padding. With
 * `stand` it stands for its session, and comes there from where it stood on the page before (`flight.tsx`).
 */
export function CreatureTile({
	id,
	mood,
	size = 16,
	stand,
	className,
}: {
	readonly id: string;
	readonly mood: Mood;
	readonly size?: number;
	readonly stand?: Stand | undefined;
	readonly className?: string | undefined;
}) {
	const tile = useRef<HTMLSpanElement>(null);
	useStand(tile, id, stand);
	const { color, beat } = creatureOf(id);
	const style: CSSProperties & Record<`--${string}`, string | number> = { "--size": `${size}px`, "--beat": beat };
	return (
		<span
			className={className === undefined ? styles.tile : `${styles.tile} ${className}`}
			data-color={color}
			data-mood={mood}
			data-studio-creature=""
			ref={tile}
			style={style}
		>
			<Creature id={id} mood={mood} />
		</span>
	);
}
