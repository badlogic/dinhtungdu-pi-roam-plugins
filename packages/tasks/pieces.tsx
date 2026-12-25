// Pieces of a project's work as live cards: what each is at, and the one thing to do about it. The project's home and
// the conversation that split them off draw the same ones.
import { Button, IconButton, Input } from "@earendil-works/elanor-react";
import { type EpochMs, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { AgentConversation, ROOT_MAIN } from "@earendil-works/pi-roam/v1/sessions";
import {
	type Action,
	ErrorLine,
	type Held,
	MoreHorizIcon,
	useAction,
	useHeld,
	useLinks,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useMemo, useState } from "react";
import type { Task, TasksKind } from "./contract.ts";
import { doingOf } from "./doing.ts";
import { messages } from "./messages.ts";
import { PieceSheet } from "./piece-sheet.tsx";
import styles from "./work.module.css";

/** What Run gives on a project's work. */
export type Run = NonNullable<Held<typeof TasksKind.contract, readonly []>["can"]["run"]>;

/** `all`: every piece there is, for the names of those one waits for. */
export function Pieces({
	pieces,
	all,
	run,
}: {
	readonly pieces: readonly Task[];
	readonly all: readonly Task[];
	readonly run: Run | undefined;
}) {
	return (
		<ul className={styles.pieces}>
			{pieces.map((piece) => (
				<Piece all={all} key={piece.id} piece={piece} run={run} />
			))}
		</ul>
	);
}

function Piece({
	piece,
	all,
	run,
}: {
	readonly piece: Task;
	readonly all: readonly Task[];
	readonly run: Run | undefined;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(run);
	const [more, setMore] = useState(false);
	const { id, title, state, session, note, at } = piece;
	const before = all.filter((one) => piece.after.includes(one.id) && one.state !== "done").map((one) => one.title);
	const words = (
		<>
			<span className={styles.name}>{title}</span>
			<span className={styles.line} data-tung-piece-line="">
				{state === "working" ? (
					session === null ? (
						t("starting")
					) : (
						<DoingLine session={session} />
					)
				) : state === "waiting" ? (
					before.length > 0 ? (
						t("waitsFor", before.join(", "))
					) : (
						t("soon")
					)
				) : state === "proposed" ? (
					piece.brief
				) : (
					note
				)}
			</span>
		</>
	);
	return (
		<li className={styles.piece} data-state={state} data-tung-piece={id}>
			<div className={styles.top}>
				<span aria-hidden className={styles.dot} />
				{session === null ? (
					<button className={styles.words} onClick={() => setMore(true)} type="button">
						{words}
					</button>
				) : (
					<a className={styles.words} href={links.href({ kind: "workspace", workspace: session })}>
						{words}
					</a>
				)}
				<span className={styles.end}>
					{state === "done" || state === "stopped" ? (
						<span className={styles.when}>
							<TimeAgo at={at as EpochMs} />
						</span>
					) : null}
					{run === undefined ? null : <Act action={action} piece={piece} run={run} />}
					<IconButton
						aria-label={t("options", title)}
						data-tung-piece-more=""
						density="compact"
						hierarchy="tertiary"
						onClick={() => setMore(true)}
					>
						<MoreHorizIcon />
					</IconButton>
				</span>
			</div>
			{state === "needs" && session !== null && run !== undefined ? (
				<Answer action={action} piece={piece} run={run} />
			) : null}
			<ErrorLine text={action.error} />
			{more ? <PieceSheet onClose={() => setMore(false)} piece={piece} run={run} /> : null}
		</li>
	);
}

/** The one press a piece asks for in its state, but for a question's answer. */
function Act({ piece, run, action }: { readonly piece: Task; readonly run: Run; readonly action: Action }) {
	const { t } = useMessages(messages);
	const { id: task, state } = piece;
	const act = {
		proposed: ["start", () => action.run((ctx) => run.start({ task }, ctx))],
		working: ["stop", () => action.run((ctx) => run.stop({ task }, ctx))],
		stopped: ["goOn", () => action.run((ctx) => run.goOn({ task }, ctx))],
		review: ["push", () => action.run((ctx) => run.land({ task }, ctx))],
		waiting: undefined,
		needs: undefined,
		done: undefined,
	}[state] as readonly ["start" | "stop" | "goOn" | "push", () => Promise<unknown>] | undefined;
	if (act === undefined) return null;
	const [name, press] = act;
	return (
		<Button
			data-tung-piece-act={name}
			density="compact"
			hierarchy={name === "stop" ? "tertiary" : "secondary"}
			onClick={() => void press()}
			pending={action.pending}
		>
			{t(name)}
		</Button>
	);
}

/** A question's answers to press, and a field for any other. */
function Answer({ piece, run, action }: { readonly piece: Task; readonly run: Run; readonly action: Action }) {
	const { t } = useMessages(messages);
	const [own, setOwn] = useState(piece.options.length === 0);
	const [text, setText] = useState("");
	const say = (answer: string) => void action.run((ctx) => run.answer({ task: piece.id, text: answer }, ctx));
	return (
		<div className={styles.answers}>
			{piece.options.map((option) => (
				<Button
					data-tung-piece-option={option}
					disabled={action.pending}
					hierarchy="secondary"
					key={option}
					onClick={() => say(option)}
				>
					{option}
				</Button>
			))}
			{own ? (
				<form
					className={styles.own}
					onSubmit={(event) => {
						event.preventDefault();
						if (text.trim() !== "") say(text.trim());
					}}
				>
					<Input
						aria-label={t("answerPlaceholder")}
						data-tung-piece-answer=""
						onChange={(event) => setText(event.currentTarget.value)}
						placeholder={t("answerPlaceholder")}
						value={text}
					/>
					<Button disabled={text.trim() === ""} hierarchy="primary" pending={action.pending} type="submit">
						{t("answer")}
					</Button>
				</form>
			) : (
				<Button hierarchy="tertiary" onClick={() => setOwn(true)}>
					{t("otherAnswer")}
				</Button>
			)}
		</div>
	);
}

const VIEW = ["view"] as const;

/** What a session's agent is at, live. */
function DoingLine({ session }: { readonly session: WorkspaceId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(AgentConversation, { session: sessionOf(session), conversation: ROOT_MAIN }, VIEW);
	const view = hold.kind === "ready" ? hold.held.data.view : null;
	const now = useMemo(() => doingOf(view), [view]);
	if (now === undefined) return t("thinking");
	return now.kind === "said" ? now.text : now.kind === "script" ? t("script") : t(now.verb, now.what);
}
