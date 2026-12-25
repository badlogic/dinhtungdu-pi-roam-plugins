// The goal in the pane: a row that has Pi work until the checks pass, how far it got, and how it ended.
import { Button, IconButton, TextArea } from "@earendil-works/elanor-react";
import {
	AddIcon,
	ErrorLine,
	ExpandMoreIcon,
	PublishedWithChangesIcon,
	useAction,
	useMessages,
	useMessageText,
} from "@earendil-works/pi-roam/v1/web";
import { useId, useState } from "react";
import styles from "./checks.module.css";
import { type Goal, ROUNDS, ROUNDS_MAX } from "./contract.ts";
import { Wish } from "./excerpt.tsx";
import { messages } from "./messages.ts";
import type { Checks } from "./setup.tsx";
import { Sign } from "./standing.tsx";

/** What Pi works at now, over the checks: Stop is all there is to press. */
export function Going({ checks, goal }: { readonly checks: Checks; readonly goal: Goal }) {
	const { t } = useMessages(messages);
	const action = useAction(checks);
	return (
		<section className={styles.part} data-tung-goal="going">
			<div className={styles.top}>
				<Sign of="running" />
				<h3 className={styles.title}>{t("goingOn")}</h3>
				<Button
					className={styles.press}
					data-tung-goal-stop=""
					hierarchy="secondary"
					onClick={() => void action.run((ctx) => checks.stop({}, ctx))}
					pending={action.pending}
				>
					{t("stop")}
				</Button>
			</div>
			<div className={styles.under}>
				<p className={styles.hint} data-tung-goal-line="">
					{t("round", goal.round, goal.rounds)}
				</p>
				<Wish text={goal.text} />
				<ErrorLine text={action.error} />
			</div>
		</section>
	);
}

/** Under the checks: how the last goal ended, and the row that begins one. */
export function GoalPart({
	checks,
	goal,
	failing,
}: {
	readonly checks: Checks;
	readonly goal: Goal | null;
	readonly failing: boolean;
}) {
	return (
		<section className={styles.part} data-tung-goal={goal?.over ?? "none"}>
			{goal === null ? null : <Ended goal={goal} />}
			<Begin checks={checks} failing={failing} goal={goal} />
		</section>
	);
}

function Ended({ goal }: { readonly goal: Goal }) {
	const { t } = useMessages(messages);
	const inWords = useMessageText();
	const { over, round, rounds, why } = goal;
	const line = {
		"": "",
		reached: t("reachedLine", round),
		rounds: t("overRounds", rounds),
		same: t("overSame"),
		stopped: t("round", round, rounds),
		failed: why === null ? "" : inWords(why),
	}[over];
	return (
		<div>
			<div className={styles.top}>
				<Sign of={over === "reached" ? "passed" : "stopped"} />
				<h3 className={styles.title}>{t(over === "reached" ? "reached" : "over")}</h3>
			</div>
			<div className={styles.under}>
				<p className={styles.hint} data-tung-goal-line="">
					{line}
				</p>
				<Wish text={goal.text} />
			</div>
		</div>
	);
}

/** One row, and under it, once pressed, what to say. */
function Begin({
	checks,
	goal,
	failing,
}: {
	readonly checks: Checks;
	readonly goal: Goal | null;
	readonly failing: boolean;
}) {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState(false);
	// What didn't come true is what one most often wants still.
	const again = goal === null || goal.over === "reached" ? undefined : goal.text;
	return (
		<div>
			<button
				aria-expanded={open}
				className={styles.row}
				data-tung-goal-begin=""
				onClick={() => setOpen(!open)}
				type="button"
			>
				<span aria-hidden="true" className={styles.sign}>
					<PublishedWithChangesIcon />
				</span>
				<span className={styles.words}>
					<span className={styles.name}>{t("begin")}</span>
					<span className={styles.hint}>{t("beginHint")}</span>
				</span>
				<span aria-hidden="true" className={styles.fold} data-open={open ? "" : undefined}>
					<ExpandMoreIcon />
				</span>
			</button>
			{open ? (
				<NewGoal checks={checks} rounds={goal?.rounds ?? ROUNDS} wish={again ?? (failing ? t("goalFix") : "")} />
			) : null}
		</div>
	);
}

function NewGoal({
	checks,
	rounds: before,
	wish,
}: {
	readonly checks: Checks;
	readonly rounds: number;
	/** What stands in the field at first. */
	readonly wish: string;
}) {
	const { t } = useMessages(messages);
	const action = useAction(checks);
	const field = useId();
	const [text, setText] = useState(wish);
	const [rounds, setRounds] = useState(before);
	return (
		<div className={`${styles.under} ${styles.form}`}>
			<label className={styles.label} htmlFor={field}>
				{t("goal")}
			</label>
			<TextArea
				className={styles.field}
				data-tung-goal-text=""
				id={field}
				maxLength={8_000}
				onChange={(event) => setText(event.currentTarget.value)}
				rows={2}
				value={text}
			/>
			<div className={styles.rounds}>
				<span className={styles.label}>{t("rounds")}</span>
				<IconButton
					className={styles.press}
					aria-label={t("fewer")}
					disabled={rounds <= 1}
					hierarchy="tertiary"
					onClick={() => setRounds(rounds - 1)}
				>
					<Minus />
				</IconButton>
				<span className={styles.number} data-tung-goal-rounds="">
					{rounds}
				</span>
				<IconButton
					className={styles.press}
					aria-label={t("more")}
					disabled={rounds >= ROUNDS_MAX}
					hierarchy="tertiary"
					onClick={() => setRounds(rounds + 1)}
				>
					<AddIcon />
				</IconButton>
			</div>
			<ErrorLine text={action.error} />
			<div className={styles.acts}>
				<Button
					className={styles.press}
					data-tung-goal-start=""
					disabled={text.trim() === ""}
					hierarchy="primary"
					onClick={() => void action.run((ctx) => checks.aim({ text: text.trim(), rounds }, ctx))}
					pending={action.pending}
				>
					{t("start")}
				</Button>
			</div>
		</div>
	);
}

/** Pi has a plus and no minus: this one is drawn as wide and as thick as that. */
function Minus() {
	return (
		<svg aria-hidden="true" fill="currentColor" viewBox="0 -960 960 960">
			<path d="M212-444v-72h536v72H212Z" />
		</svg>
	);
}
