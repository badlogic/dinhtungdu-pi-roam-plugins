// The checks beside a conversation: how they stand, each command with what it said, Run, and the goal. Before there are
// any it is where they are named.
import { Button, IconButton } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import {
	EditIcon,
	ErrorLine,
	ExpandMoreIcon,
	useAction,
	useHeld,
	useMessages,
	useMessageText,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useState } from "react";
import styles from "./checks.module.css";
import { type Now, type Result, SessionChecks } from "./contract.ts";
import { Output } from "./excerpt.tsx";
import { GoalPart, Going } from "./goal.tsx";
import { messages } from "./messages.ts";
import { type Checks, Proposal, Setup } from "./setup.tsx";
import { Sign } from "./standing.tsx";

const NOW = ["now"] as const;

export function ChecksScreen({ session }: SidePartProps<undefined>) {
	return <Shown key={session} session={session} />;
}

function Shown({ session }: { readonly session: SessionId }) {
	const inWords = useMessageText();
	const hold = useHeld(SessionChecks, { session }, NOW);
	const [editing, setEditing] = useState(false);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind !== "ready") return null;
	const { plain: checks } = hold.held;
	const { now } = hold.held.data;
	const { commands, proposed, problem, looked, goal } = now;
	if (!looked) return null;
	if (problem !== null && commands.length === 0)
		return (
			<p className={`${styles.pane} ${styles.quietly}`} data-tung-checks-problem="">
				{inWords(problem)}
			</p>
		);
	const going = goal?.over === "";
	return (
		<div className={styles.pane} data-tung-checks-pane="">
			{going ? <Going checks={checks} goal={goal} /> : null}
			{proposed === null ? null : <Proposal checks={checks} commands={commands} proposed={proposed} />}
			{editing ? (
				<Setup checks={checks} commands={commands} onDone={() => setEditing(false)} />
			) : commands.length > 0 ? (
				<>
					<Standings checks={checks} now={now} onEdit={() => setEditing(true)} />
					{problem === null ? null : <ErrorLine text={inWords(problem)} />}
					{going ? null : <GoalPart checks={checks} failing={now.standing === "failed"} goal={goal} />}
				</>
			) : proposed === null ? (
				<Setup checks={checks} commands={commands} />
			) : null}
		</div>
	);
}

function Standings({
	checks,
	now,
	onEdit,
}: {
	readonly checks: Checks;
	readonly now: Now;
	readonly onEdit: () => void;
}) {
	const { t } = useMessages(messages);
	const running = useAction(checks);
	const stopping = useAction(checks);
	const { standing, commands, results, at, moved, goal } = now;
	const runs = standing === "running";
	// A goal runs them by itself, and its Stop is over them.
	const going = goal?.over === "";
	// Commands changed since: what the old ones said is of no use, what is run next is.
	const shown = commands.map(
		(command): Result =>
			results.find((result) => result.command === command) ?? {
				command,
				state: "waiting",
				exit: null,
				output: "",
				took: 0,
			},
	);
	const wrong = shown.find(({ state }) => state === "failed");
	return (
		<section className={styles.part}>
			<div className={styles.top}>
				<Sign of={standing} />
				<h3 className={styles.title} data-tung-checks-standing={standing}>
					{t(standing)}
				</h3>
				{at === 0 || runs ? null : (
					<span className={styles.when}>
						<TimeAgo at={at as never} />
					</span>
				)}
				{going ? null : runs ? (
					<Button
						className={styles.press}
						data-tung-checks-stop=""
						hierarchy="secondary"
						onClick={() => void stopping.run((ctx) => checks.stop({}, ctx))}
						pending={stopping.pending}
					>
						{t("stop")}
					</Button>
				) : (
					<>
						<IconButton
							aria-label={t("edit")}
							className={`${styles.press} ${styles.change}`}
							data-tung-checks-edit=""
							hierarchy="tertiary"
							onClick={onEdit}
							title={t("edit")}
						>
							<EditIcon />
						</IconButton>
						<Button
							className={styles.press}
							data-tung-checks-run=""
							hierarchy={standing === "passed" || standing === "failed" ? "secondary" : "primary"}
							onClick={() => void running.run((ctx) => checks.run({}, ctx))}
							pending={running.pending}
						>
							{t(at === 0 ? "run" : "runAgain")}
						</Button>
					</>
				)}
			</div>
			{standing === "stale" ? (
				<p className={`${styles.hint} ${styles.under}`}>{t(moved ? "movedLine" : "staleLine")}</p>
			) : null}
			<ErrorLine text={running.error ?? stopping.error} />
			<ul className={styles.results} data-stale={standing === "stale" ? "" : undefined}>
				{shown.map((result) => (
					<Command first={result === wrong} key={`${result.command} ${result.state}`} result={result} />
				))}
			</ul>
		</section>
	);
}

/** One command, a press for what it said; the first that failed is open from the start. */
function Command({ result, first }: { readonly result: Result; readonly first: boolean }) {
	const { t } = useMessages(messages);
	const { command, state, exit, output, took } = result;
	const over = state === "passed" || state === "failed";
	const [open, setOpen] = useState(first);
	return (
		<li data-state={state} data-tung-check={command}>
			<button
				aria-expanded={over ? open : undefined}
				aria-label={t("result", command, t(state))}
				className={styles.row}
				disabled={!over}
				onClick={() => setOpen(!open)}
				type="button"
			>
				<Sign of={state} />
				<code className={styles.code} data-open={open ? "" : undefined}>
					{command}
				</code>
				<span className={styles.end}>
					{!over ? "" : state === "failed" && exit === null ? t("noExit") : t("took", took)}
				</span>
				<span aria-hidden="true" className={styles.fold} data-open={open ? "" : undefined}>
					{over ? <ExpandMoreIcon /> : null}
				</span>
			</button>
			{over && open ? (
				<div className={styles.under}>
					{output === "" ? <p className={styles.hint}>{t("noOutput")}</p> : <Output text={output} />}
				</div>
			) : null}
		</li>
	);
}
