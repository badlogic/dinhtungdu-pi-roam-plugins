// The tour's steps at a glance: each a row that opens it, those looked at ticked, and one button for the next.
import { Button } from "@earendil-works/elanor-react";
import { CheckIcon, ChevronRightIcon, ErrorLine, RefreshIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Problem, Step } from "./contract.ts";
import { messages } from "./messages.ts";
import { type Press, Size, Why } from "./offer.tsx";
import type { Change } from "./read.ts";
import styles from "./tour.module.css";

export function Overview({
	steps,
	seen,
	go,
	change,
	stale,
	press,
	problem,
	why,
}: {
	readonly steps: readonly Step[];
	/** The numbers of the steps looked at, the last one last. */
	readonly seen: ReadonlySet<number>;
	readonly go: (to: number) => void;
	readonly change: Change;
	/** How many files are not as the tour read them. */
	readonly stale: number;
	readonly press: Press;
	readonly problem: Problem | null;
	/** Why it can't be said what changed since. */
	readonly why: string | undefined;
}) {
	const { t } = useMessages(messages);
	// The next one not looked at after the last that was, else the first there is; 0 when all were.
	const unseen = steps.map((_, at) => at + 1).filter((number) => !seen.has(number));
	const last = [...seen].at(-1) ?? 0;
	const left = unseen.find((number) => number > last) ?? unseen[0] ?? 0;
	const again = (className: string | undefined) =>
		press.make === undefined ? null : (
			<Button
				className={className}
				data-tung-tour-again=""
				density="compact"
				hierarchy={stale > 0 ? "secondary" : "tertiary"}
				iconStart={stale > 0 ? undefined : <RefreshIcon />}
				onClick={() => void press.make?.()}
				pending={press.pending}
			>
				{t("again")}
			</Button>
		);
	return (
		<div className={styles.pane} data-tung-tour="overview">
			<div className={styles.scroll}>
				<Size change={change} />
				{stale === 0 ? null : (
					<div className={styles.stale} data-tung-tour-stale={stale}>
						<span>{t("since", stale)}</span>
						{again(undefined)}
					</div>
				)}
				<Why problem={problem} />
				<ErrorLine text={press.error ?? why} />
				<ol className={styles.steps}>
					{steps.map((step, at) => (
						<li key={step.files[0]}>
							<Glance number={at + 1} onOpen={() => go(at + 1)} seen={seen.has(at + 1)} step={step} />
						</li>
					))}
				</ol>
				{stale > 0 ? null : again(styles.again)}
			</div>
			<footer className={styles.foot}>
				<Button
					className={styles.next}
					data-studio-ends=""
					data-tung-tour-next=""
					onClick={() => go(Math.max(1, left))}
				>
					{seen.size === 0 ? t("start") : left === 0 ? t("startAgain") : t("goOn", left)}
				</Button>
			</footer>
		</div>
	);
}

/** One step in the overview. */
function Glance({
	step,
	number,
	seen,
	onOpen,
}: {
	readonly step: Step;
	readonly number: number;
	readonly seen: boolean;
	readonly onOpen: () => void;
}) {
	const { t } = useMessages(messages);
	const { title, text, files, rest } = step;
	return (
		<button className={styles.glance} data-tung-tour-step={number} onClick={onOpen} type="button">
			<span className={styles.number} data-seen={seen || undefined}>
				{seen ? <CheckIcon aria-label={t("seen")} /> : number}
			</span>
			<strong>{rest ? t("rest") : title}</strong>
			<small>
				{t("files", files.length)}
				<ChevronRightIcon />
			</small>
			<span className={styles.about}>{rest ? t("restText") : text}</span>
		</button>
	);
}
