// The points at the top of the pane: one line how they stand, then each as a row that opens to its last try, step by step,
// with what there is to look at and what was read underneath.
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { ExpandMoreIcon, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useMemo, useState } from "react";
import styles from "./checks.module.css";
import type { Point, Seen, Step, Tally, Try } from "./contract.ts";
import { Output } from "./excerpt.tsx";
import { Gallery, type Shot, type Words } from "./gallery.tsx";
import { messages } from "./messages.ts";
import { verdictOf, wholeOf } from "./points.ts";
import { Sign } from "./standing.tsx";

/** What there is besides the proven, the worst first: "1 failed, 2 out of date". The rest wasn't tried yet. */
export function useRest(): (tally: Tally) => string {
	const { t } = useMessages(messages);
	return (tally) =>
		(["failed", "stale", "unchecked"] as const)
			.flatMap((standing) => (tally[standing] === 0 ? [] : [t("some", tally[standing], t(standing).toLowerCase())]))
			.join(", ");
}

export function PointsPart({
	session,
	points,
	tally,
}: {
	readonly session: SessionId;
	readonly points: readonly Point[];
	readonly tally: Tally;
}) {
	const { t } = useMessages(messages);
	const rest = useRest()(tally);
	const whole = wholeOf("none", tally);
	const first = points.find(({ standing }) => standing === "failed");
	return (
		<section className={styles.part}>
			<div className={`${styles.top} ${styles.head}`}>
				<Sign of={whole} />
				<h3 className={styles.title} data-tung-proof={whole}>
					{t("head", tally.proven, tally.all)}
				</h3>
				{rest === "" ? null : <span className={styles.rest}>{rest}</span>}
			</div>
			<ul className={styles.results}>
				{points.map((point) => (
					// What it opens to at first is by how it stands: anew once that changes.
					<Row first={point === first} key={`${point.id} ${point.standing}`} point={point} session={session} />
				))}
			</ul>
		</section>
	);
}

function Row({
	session,
	point,
	first,
}: {
	readonly session: SessionId;
	readonly point: Point;
	readonly first: boolean;
}) {
	const { t } = useMessages(messages);
	const { text, standing, last } = point;
	const [open, setOpen] = useState(first);
	// Why it wasn't checked is all there is to say of it, unless some of the way was gone.
	const opens = last !== null && last.steps.length > 0;
	const note =
		standing === "failed"
			? last?.steps.find(({ held }) => !held)?.saw
			: standing === "unchecked"
				? last?.why
				: undefined;
	// What a ring or a tick says alone is said to those who can't see it.
	const quiet = standing === "proven" || standing === "untried";
	return (
		<li data-standing={standing} data-tung-point={point.id}>
			<button
				aria-expanded={opens ? open : undefined}
				className={`${styles.row} ${styles.point}`}
				disabled={!opens}
				onClick={() => setOpen(!open)}
				type="button"
			>
				<Sign of={standing} />
				<span className={styles.words}>{text}</span>
				<span className={styles.end} data-failed={standing === "failed" ? "" : undefined}>
					{quiet ? <span className={styles.unseen}>{t(standing)}</span> : t(standing)}
				</span>
				<span aria-hidden="true" className={styles.fold} data-open={open ? "" : undefined}>
					{opens ? <ExpandMoreIcon /> : null}
				</span>
				{note === undefined ? null : (
					<span
						className={`${styles.note} ${standing === "failed" ? styles.wrong : styles.hint}`}
						data-tung-point-note=""
					>
						{note}
					</span>
				)}
			</button>
			{opens && open ? <Tried last={last} point={point} session={session} /> : null}
		</li>
	);
}

function Tried({
	session,
	point: { id, text, standing },
	last,
}: {
	readonly session: SessionId;
	readonly point: Point;
	readonly last: Try;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { steps, machine } = last;
	const shots = useMemo(() => {
		const of = { place: session as string as WorkspaceId, machine: machine as MachineId };
		const shot = ({ picture, film }: Seen, title: string, said: string | null): Shot[] =>
			picture === null ? [] : [{ ...of, ...picture, video: film, title, said }];
		return steps.flatMap(({ did, before, ...now }) => [
			...(before === null ? [] : shot(before, did, t("before"))),
			...shot(now, did, before === null ? null : t("after")),
		]);
	}, [session, machine, steps, t]);
	const words: Words = {
		close: t("close"),
		previous: t("previous"),
		next: t("next"),
		notPlayed: t("notPlayed"),
		play: (name) => t("play", name),
		larger: (name) => t("larger", name),
	};
	return (
		<div className={`${styles.under} ${styles.tried}`} data-tung-tried={id}>
			<p className={styles.hint}>
				{standing === "stale" ? <>{t(verdictOf(last) === "failed" ? "wasFailed" : "wasProven")} </> : null}
				{t("by")}{" "}
				<a
					className={styles.link}
					href={links.href({ kind: "workspace", workspace: last.by as string as WorkspaceId })}
				>
					{last.name}
				</a>
				, <TimeAgo at={last.at as never} />
			</p>
			<Gallery name={`tung-proof-${id}`} shots={shots} words={words}>
				{(there, draw) => (
					<ol aria-label={text} className={styles.steps}>
						{steps.map((step, nth) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: a try's steps never change, and two may read the same.
							<OneStep draw={draw} key={nth} nth={nth + 1} step={step} there={there} />
						))}
					</ol>
				)}
			</Gallery>
		</div>
	);
}

function OneStep({
	step: { did, before, ...now },
	nth,
	there,
	draw,
}: {
	readonly step: Step;
	readonly nth: number;
	readonly there: readonly Shot[];
	readonly draw: (shot: Shot) => React.ReactNode;
}) {
	const { t } = useMessages(messages);
	const mine = there.filter(({ path }) => path === before?.picture?.path || path === now.picture?.path);
	return (
		<li className={styles.step} data-tung-step={now.held ? "held" : "failed"}>
			<span aria-hidden="true" className={styles.nth}>
				{now.held ? <small>{nth}</small> : <Sign of="failed" />}
			</span>
			<div className={styles.seen}>
				<span>{did}</span>
				{before === null ? null : <span className={styles.hint}>{t("sawBefore", before.saw)}</span>}
				<span className={now.held ? styles.hint : styles.missed}>
					{before === null ? now.saw : t("sawAfter", now.saw)}
				</span>
				{mine.length === 0 ? null : <div className={styles.shots}>{mine.map(draw)}</div>}
				{before === null || before.read === "" ? null : <Read said={t("readBefore")} text={before.read} />}
				{now.read === "" ? null : (
					<Read said={before === null || before.read === "" ? undefined : t("readAfter")} text={now.read} />
				)}
			</div>
		</li>
	);
}

/** What a program printed, or what was read underneath. */
function Read({ said, text }: { readonly said: string | undefined; readonly text: string }) {
	return (
		<div className={styles.read}>
			{said === undefined ? null : <span className={styles.hint}>{said}</span>}
			<Output text={text} />
		</div>
	);
}
