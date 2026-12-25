// The checks beside a conversation: how they stand, each command with the end of its output, Run, and the goal. Before
// there are any it is where they are named.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import {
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
import { GoalPart } from "./goal.tsx";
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
	const { commands, proposed, problem, looked } = now;
	if (!looked) return null;
	if (problem !== null && commands.length === 0) return <p className={styles.pane}>{inWords(problem)}</p>;
	return (
		<div className={styles.pane} data-tung-checks-pane="">
			{proposed === null ? null : <Proposal checks={checks} commands={commands} proposed={proposed} />}
			{editing ? (
				<Setup checks={checks} commands={commands} onDone={() => setEditing(false)} />
			) : commands.length > 0 ? (
				<>
					<Standings checks={checks} now={now} onEdit={() => setEditing(true)} />
					{problem === null ? null : <ErrorLine text={inWords(problem)} />}
					<GoalPart checks={checks} goal={now.goal} />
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
	const said = {
		none: "",
		running: "",
		unknown: t("unknownLine"),
		passed: t("passedLine"),
		failed: t("failedLine"),
		stale: t(moved ? "movedLine" : "staleLine"),
	}[standing];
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
	return (
		<section className={styles.standings}>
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
				{runs ? (
					<Button
						data-tung-checks-stop=""
						hierarchy="secondary"
						onClick={() => void stopping.run((ctx) => checks.stop({}, ctx))}
						pending={stopping.pending}
					>
						{t("stop")}
					</Button>
				) : (
					<Button
						data-tung-checks-run=""
						hierarchy={standing === "passed" ? "secondary" : "primary"}
						onClick={() => void running.run((ctx) => checks.run({}, ctx))}
						pending={running.pending}
					>
						{t(at === 0 ? "run" : "runAgain")}
					</Button>
				)}
			</div>
			{said === "" ? null : <p className={styles.hint}>{said}</p>}
			<ErrorLine text={running.error ?? stopping.error} />
			<ul className={styles.results} data-stale={standing === "stale" ? "" : undefined}>
				{shown.map((result) => (
					<Command key={`${result.command} ${result.state}`} result={result} />
				))}
			</ul>
			{runs || goal?.over === "" ? null : (
				<div>
					<Button
						className={styles.quiet}
						data-tung-checks-edit=""
						density="compact"
						hierarchy="tertiary"
						onClick={onEdit}
					>
						{t("edit")}
					</Button>
				</div>
			)}
		</section>
	);
}

/** One command; what a failed one said is open from the start. */
function Command({ result }: { readonly result: Result }) {
	const { t } = useMessages(messages);
	const { command, state, exit, output, took } = result;
	const over = state === "passed" || state === "failed";
	const [open, setOpen] = useState(state === "failed");
	const end =
		state === "failed" ? (exit === null ? t("noExit") : t("exit", exit)) : state === "passed" ? t("took", took) : "";
	return (
		<li className={styles.result} data-tung-check={command} data-state={state}>
			<button
				aria-expanded={over ? open : undefined}
				className={styles.command}
				disabled={!over}
				onClick={() => setOpen(!open)}
				type="button"
			>
				<Sign of={state} />
				<code>{command}</code>
				<span className={styles.end}>{end}</span>
				<span aria-hidden="true" className={styles.fold} data-open={open ? "" : undefined}>
					{over ? <ExpandMoreIcon /> : null}
				</span>
			</button>
			{over && open ? (
				output === "" ? (
					<p className={styles.empty}>{t("noOutput")}</p>
				) : (
					<pre className={styles.output} ref={toEnd}>
						{output}
					</pre>
				)
			) : null}
		</li>
	);
}

/** What went wrong is said at the end. */
const toEnd = (element: HTMLPreElement | null) => {
	if (element !== null) element.scrollTop = element.scrollHeight;
};
