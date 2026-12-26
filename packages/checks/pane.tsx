// The proof beside a conversation: what should be true with how it was tried, and under it, quieter, the project's commands
// with what each said, and the goal.
import { Button, IconButton } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import {
	EditIcon,
	ErrorLine,
	ExpandMoreIcon,
	TerminalIcon,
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
import { PointsPart } from "./proof.tsx";
import { type Checks, Proposal, Setup } from "./setup.tsx";
import { Sign } from "./standing.tsx";

const NOW = ["now", "points"] as const;

export function ChecksScreen({ session }: SidePartProps<undefined>) {
	return <Shown key={session} session={session} />;
}

function Shown({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const inWords = useMessageText();
	const hold = useHeld(SessionChecks, { session }, NOW);
	const [editing, setEditing] = useState(false);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind !== "ready") return null;
	const { plain: checks } = hold.held;
	const { now, points } = hold.held.data;
	const { commands, proposed, problem, looked, goal, tally } = now;
	if (!looked) return null;
	if (problem !== null && commands.length === 0 && points.length === 0)
		return (
			<p className={`${styles.pane} ${styles.quietly}`} data-tung-checks-problem="">
				{inWords(problem)}
			</p>
		);
	const going = goal?.over === "";
	return (
		<div className={styles.pane} data-tung-checks-pane="">
			{proposed === null ? null : <Proposal checks={checks} commands={commands} proposed={proposed} />}
			{points.length > 0 ? (
				<PointsPart points={points} session={session} tally={tally} />
			) : proposed === null && commands.length === 0 ? (
				<p className={`${styles.nothing} ${styles.quietly}`}>{t("empty")}</p>
			) : null}
			{going ? <Going checks={checks} goal={goal} /> : null}
			{problem === null ? null : <ErrorLine text={inWords(problem)} />}
			{editing ? (
				<Setup checks={checks} commands={commands} onDone={() => setEditing(false)} />
			) : commands.length > 0 ? (
				<>
					<Standings checks={checks} now={now} onEdit={() => setEditing(true)} />
					{going ? null : <GoalPart checks={checks} failing={now.standing === "failed"} goal={goal} />}
				</>
			) : proposed === null && problem === null ? (
				<First checks={checks} />
			) : null}
		</div>
	);
}

/** No commands yet: a row, and under it, once pressed, what to run. */
function First({ checks }: { readonly checks: Checks }) {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState(false);
	return (
		<section className={styles.part}>
			<button
				aria-expanded={open}
				className={styles.row}
				data-tung-checks-begin=""
				onClick={() => setOpen(!open)}
				type="button"
			>
				<span aria-hidden="true" className={styles.sign}>
					<TerminalIcon />
				</span>
				<span className={styles.words}>
					<span className={styles.name}>{t("commands")}</span>
					<span className={styles.hint}>{t("commandsSet")}</span>
				</span>
				<span aria-hidden="true" className={styles.fold} data-open={open ? "" : undefined}>
					<ExpandMoreIcon />
				</span>
			</button>
			{open ? (
				<div className={styles.under}>
					<Setup checks={checks} commands={[]} titled={false} />
				</div>
			) : null}
		</section>
	);
}

/** The commands. Under points they are one line, until one fails or is at work or someone opens them. */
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
	const { standing, commands, results, at, moved, goal, tally } = now;
	const folds = tally.all > 0;
	const [chosen, setChosen] = useState<boolean>();
	const open = !folds || (chosen ?? (standing === "failed" || standing === "running"));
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
				<h3 className={`${styles.title} ${styles.second}`} data-tung-checks-standing={standing}>
					{folds ? (
						<button
							aria-expanded={open}
							className={styles.folds}
							data-tung-checks-fold=""
							onClick={() => setChosen(!open)}
							type="button"
						>
							{t("commandsHead")}
							<span aria-hidden="true" className={styles.fold} data-open={open ? "" : undefined}>
								<ExpandMoreIcon />
							</span>
						</button>
					) : (
						t("commandsHead")
					)}
				</h3>
				<span className={styles.when}>
					{t(standing)}
					{at === 0 || runs ? null : (
						<>
							, <TimeAgo at={at as never} />
						</>
					)}
				</span>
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
							hierarchy="secondary"
							onClick={() => void running.run((ctx) => checks.run({}, ctx))}
							pending={running.pending}
						>
							{t(at === 0 ? "run" : "runAgain")}
						</Button>
					</>
				)}
			</div>
			{open && standing === "stale" ? (
				<p className={`${styles.hint} ${styles.under}`}>{t(moved ? "movedLine" : "staleLine")}</p>
			) : null}
			<ErrorLine text={running.error ?? stopping.error} />
			{open ? (
				<ul className={styles.results} data-stale={standing === "stale" ? "" : undefined}>
					{shown.map((result) => (
						<Command first={result === wrong} key={`${result.command} ${result.state}`} result={result} />
					))}
				</ul>
			) : null}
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
