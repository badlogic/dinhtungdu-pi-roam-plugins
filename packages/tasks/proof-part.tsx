// What done means for a piece and how it was found in the running app: one sign on its card, and in its sheet each point
// with what was seen and what there is to look at.
import { CheckIcon, CloseIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { Gallery } from "./gallery.tsx";
import { messages } from "./messages.ts";
import { shotsOf, useWords } from "./pictures.tsx";
import { type Outcome, outcomeOf } from "./points.ts";
import type { Point, Task } from "./shapes.ts";
import styles from "./work.module.css";

/** The same signs as over the points in a session's own Proof: a tick, a cross, a ring, and one with a bar for what couldn't be tried. */
function Sign({ of, label }: { readonly of: Outcome | Point["standing"]; readonly label: string }) {
	return (
		<span aria-label={label} className={styles.sign} data-sign={of} role="img" title={label}>
			{of === "proven" ? (
				<CheckIcon />
			) : of === "failed" ? (
				<CloseIcon />
			) : (
				// Pi has no empty ring: this one is as wide and as thick as its other signs are drawn.
				<svg aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" viewBox="0 0 16 16">
					<circle cx="8" cy="8" r="5" />
					{of === "unchecked" ? <path d="M5.75 8h4.5" /> : null}
				</svg>
			)}
		</span>
	);
}

/** How a piece was found, in words; `undefined`: nobody tried it. */
function useFound({ points, proof }: Pick<Task, "points" | "proof">): string | undefined {
	const { t } = useMessages(messages);
	const outcome = outcomeOf({ points, proof });
	const proven = points.filter(({ standing }) => standing === "proven").length;
	if (outcome === undefined) return undefined;
	if (outcome === "proven") return t("allProven", points.length);
	return proven === 0 && outcome === "unproven" ? t("notProven") : t("someProven", proven, points.length);
}

export function ProofSign({ piece }: { readonly piece: Task }) {
	const found = useFound(piece);
	const outcome = outcomeOf(piece);
	return outcome === undefined || found === undefined ? null : (
		<Sign label={`${found.slice(0, 1).toUpperCase()}${found.slice(1)}`} of={outcome} />
	);
}

/** How a piece stands, with how it was found: the line under its name. */
export function useStands(piece: Task): string {
	const { t } = useMessages(messages);
	const found = useFound(piece);
	if (piece.state === "working" && piece.proof === "trying") return t("trying");
	return found === undefined ? t(piece.state) : t("stands", t(piece.state), found);
}

export function ProofPart({ piece }: { readonly piece: Task }) {
	const { t } = useMessages(messages);
	const words = useWords();
	const { id, points, pictures } = piece;
	const shots = useMemo(
		() =>
			points.flatMap(({ text, picture: path }) =>
				shotsOf(
					pictures
						.filter(({ now }) => path !== "" && now.path === path)
						.map((picture) => ({ task: id, title: text, picture })),
					{ before: t("before"), after: t("after") },
				).map((shot) => ({ of: path, shot })),
			),
		[id, points, pictures, t],
	);
	const all = useMemo(() => shots.map(({ shot }) => shot), [shots]);
	return (
		<Gallery name="tung-proof" shots={all} words={words}>
			{(there, draw) => (
				<ul aria-label={t("points")} className={styles.points} data-tung-points={points.length}>
					{points.map(({ text, standing, note, picture }) => {
						const mine = shots.filter(({ of, shot }) => of === picture && there.includes(shot));
						return (
							<li data-standing={standing} data-tung-piece-point="" key={text}>
								<Sign label={t(`point_${standing}`)} of={standing} />
								<span>{text}</span>
								{note === "" ? null : (
									<span className={styles.hint} data-failed={standing === "failed" ? "" : undefined}>
										{standing === "unchecked" ? t("uncheckedWhy", note) : note}
									</span>
								)}
								{mine.length === 0 ? null : (
									<div className={styles.pictures} data-tung-pictures={mine.length}>
										{mine.map(({ shot }) => draw(shot))}
									</div>
								)}
							</li>
						);
					})}
				</ul>
			)}
		</Gallery>
	);
}
