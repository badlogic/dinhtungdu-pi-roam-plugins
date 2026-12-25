// The goal in the pane: saying one, how far it got, and how it ended.
import { Button, IconButton, TextArea } from "@earendil-works/elanor-react";
import { AddIcon, ErrorLine, useAction, useMessages, useMessageText } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import styles from "./checks.module.css";
import { type Goal, ROUNDS, ROUNDS_MAX } from "./contract.ts";
import { messages } from "./messages.ts";
import type { Checks } from "./setup.tsx";

export function GoalPart({ checks, goal }: { readonly checks: Checks; readonly goal: Goal | null }) {
	const { t } = useMessages(messages);
	const [anew, setAnew] = useState(false);
	return (
		<section className={styles.goal} data-tung-goal={goal?.over === "" ? "going" : (goal?.over ?? "none")}>
			<h3 className={styles.heading}>{t("goal")}</h3>
			{goal === null || (anew && goal.over !== "") ? (
				<NewGoal checks={checks} onStarted={() => setAnew(false)} rounds={goal?.rounds ?? ROUNDS} />
			) : (
				<Going checks={checks} goal={goal} onAnother={() => setAnew(true)} />
			)}
		</section>
	);
}

function Going({
	checks,
	goal,
	onAnother,
}: {
	readonly checks: Checks;
	readonly goal: Goal;
	readonly onAnother: () => void;
}) {
	const { t } = useMessages(messages);
	const inWords = useMessageText();
	const action = useAction(checks);
	const { over, round, rounds, why } = goal;
	const ends = {
		"": t("round", round, rounds),
		reached: t("reached"),
		rounds: t("overRounds", rounds),
		same: t("overSame"),
		stopped: t("overStopped"),
		failed: t("overFailed", why === null ? "" : inWords(why)),
	} as const;
	return (
		<>
			<p className={styles.wish}>{goal.text}</p>
			<div className={styles.outcome}>
				<span data-tung-goal-line="">{ends[over]}</span>
				{over === "" ? (
					<Button
						data-tung-goal-stop=""
						hierarchy="secondary"
						onClick={() => void action.run((ctx) => checks.stop({}, ctx))}
						pending={action.pending}
					>
						{t("stop")}
					</Button>
				) : (
					<Button data-tung-goal-another="" hierarchy="secondary" onClick={onAnother}>
						{t("another")}
					</Button>
				)}
			</div>
			<ErrorLine text={action.error} />
		</>
	);
}

function NewGoal({
	checks,
	rounds: before,
	onStarted,
}: {
	readonly checks: Checks;
	readonly rounds: number;
	readonly onStarted: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(checks);
	const [text, setText] = useState("");
	const [rounds, setRounds] = useState(before);
	const start = async () => {
		const done = await action.run((ctx) => checks.aim({ text: text.trim(), rounds }, ctx));
		if (done.kind === "done") onStarted();
	};
	return (
		<>
			<span className={styles.hint}>{t("goalHint")}</span>
			<TextArea
				aria-label={t("goal")}
				className={styles.wishes}
				data-tung-goal-text=""
				maxLength={8_000}
				onChange={(event) => setText(event.currentTarget.value)}
				placeholder={t("goalEmpty")}
				rows={3}
				value={text}
			/>
			<div className={styles.outcome}>
				<span className={styles.rounds}>
					{t("rounds")}
					<IconButton
						aria-label={t("fewer")}
						density="compact"
						disabled={rounds <= 1}
						hierarchy="secondary"
						onClick={() => setRounds(rounds - 1)}
					>
						<Minus />
					</IconButton>
					<span className={styles.number} data-tung-goal-rounds="">
						{rounds}
					</span>
					<IconButton
						aria-label={t("more")}
						density="compact"
						disabled={rounds >= ROUNDS_MAX}
						hierarchy="secondary"
						onClick={() => setRounds(rounds + 1)}
					>
						<AddIcon />
					</IconButton>
				</span>
				<Button
					data-tung-goal-start=""
					disabled={text.trim() === ""}
					hierarchy="primary"
					onClick={() => void start()}
					pending={action.pending}
				>
					{t("start")}
				</Button>
			</div>
			<ErrorLine text={action.error} />
		</>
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
