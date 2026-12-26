// The project's work as rows, each as Home shows a session: its face, its name, what it is at and since when. What waits
// on the person stands out as a card with the answer on it. The project's home and its conversation draw the same ones.
import { Button, IconButton, Input } from "@earendil-works/elanor-react";
import {
	type EpochMs,
	type MessagesOf,
	type RequestId,
	type SessionId,
	sessionOf,
	type Translator,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	type Action,
	ErrorLine,
	type Held,
	MoreHorizIcon,
	plugin,
	RequestSheet,
	StopCircleIcon,
	useAction,
	useComponent,
	useLinks,
	useMessages,
	useRequest,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useState } from "react";
import type { TasksKind } from "./contract.ts";
import { plain } from "./doing.ts";
import { DoingLine } from "./doing-line.tsx";
import { Face, type Mood, moodOf } from "./face.tsx";
import { messages } from "./messages.ts";
import { PieceSheet } from "./piece-sheet.tsx";
import { ProofSign } from "./proof-part.tsx";
import type { Other } from "./sessions.ts";
import { CALM, type Task } from "./shapes.ts";
import styles from "./work.module.css";
import { Worked } from "./worked.tsx";

/** What Run gives on a project's work. */
export type Run = NonNullable<Held<typeof TasksKind.contract, readonly []>["can"]["run"]>;

/** One row: `to` is where a press goes, an address or what it does; `acts` show in its time's place under a pointer. */
function Row({
	session,
	mood,
	done = false,
	name,
	line,
	time,
	to,
	acts,
}: {
	readonly session: string | null;
	readonly mood: Mood;
	readonly done?: boolean;
	readonly name: string;
	readonly line: ReactNode;
	/** What stands at its end: since when, or how long. */
	readonly time: ReactNode;
	readonly to: string | (() => void);
	readonly acts?: ReactNode;
}) {
	const words = (
		<>
			<span className={styles.name}>{name}</span>
			<span className={styles.line} data-tung-piece-line="">
				{line}
			</span>
		</>
	);
	return (
		<div className={styles.row}>
			<Face done={done} mood={mood} session={session} />
			{typeof to === "string" ? (
				<a className={styles.words} href={to}>
					{words}
				</a>
			) : (
				<button className={styles.words} onClick={to} type="button">
					{words}
				</button>
			)}
			<span className={styles.end}>
				{time}
				{acts === undefined ? null : <span className={styles.acts}>{acts}</span>}
			</span>
		</div>
	);
}

/** What a piece is about: the first words of what it is told, without the marks of a list or a heading. */
export function aboutOf({ brief, title }: Pick<Task, "brief" | "title">): string {
	const about = plain(brief.trim().split(/\n\s*(?:\n|[-*#])/)[0] ?? "");
	return about === title ? "" : about;
}

/** `all`: every piece there is, for the names of those one waits for. */
export function Pieces({
	pieces,
	all,
	run,
	busy = "",
}: {
	readonly pieces: readonly Task[];
	readonly all: readonly Task[];
	readonly run: Run | undefined;
	/** The machine that is too busy for those that wait, `""`: none is. */
	readonly busy?: string;
}) {
	return (
		<ul className={styles.rows}>
			{pieces.map((piece) => (
				<Piece all={all} busy={busy} key={piece.id} piece={piece} run={run} />
			))}
		</ul>
	);
}

const SHORT = {
	proposed: "proposed",
	waiting: "isWaiting",
	working: "working",
	needs: "isAsking",
	review: "review",
	stopped: "stopped",
	done: "done",
} as const satisfies Record<Task["state"], string>;

/** A copy of the component packages/limits/contract.web.ts offers: what a command is about that runs for a while, over `children`. */
const LongRun = plugin("tung.limits").component<{ readonly session: SessionId; readonly children: ReactNode }>(
	"long-run",
);

function LongRunOf({ session, children }: { readonly session: WorkspaceId | null; readonly children: ReactNode }) {
	const Words = useComponent(LongRun);
	return Words === undefined || session === null ? (
		children
	) : (
		<span className={styles.cardNow}>
			<Words session={sessionOf(session)}>{children}</Words>
		</span>
	);
}

/** Pieces in the conversation: one line each, its name and a word for how it is. A press opens its session. */
export function Compact({
	pieces,
	all,
	run,
	busy,
}: {
	readonly pieces: readonly Task[];
	readonly all: readonly Task[];
	readonly run: Run | undefined;
	readonly busy: string;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const [about, setAbout] = useState<number>();
	const open = pieces.find(({ id }) => id === about);
	return (
		<ul className={styles.cards}>
			{pieces.map((piece) => {
				const { id, title, state, session, trouble } = piece;
				const tried = state === "working" && piece.proof === "trying";
				const words = (
					<>
						<Face done={state === "done"} mood={moodOf(state)} session={session} size={16} />
						<span className={styles.cardName}>{title}</span>
						<ProofSign piece={piece} />
						<LongRunOf session={state === "working" && !tried ? session : null}>
							<span className={styles.cardState}>
								{t(trouble === "failed" ? "isStuck" : tried ? "isTrying" : SHORT[state])}
							</span>
							{state === "working" || state === "done" ? <Worked piece={piece} short /> : null}
						</LongRunOf>
					</>
				);
				return (
					<li data-state={state} data-tung-piece={id} key={id}>
						{session === null ? (
							<button className={styles.card} onClick={() => setAbout(id)} type="button">
								{words}
							</button>
						) : (
							<a className={styles.card} href={links.href({ kind: "workspace", workspace: session })}>
								{words}
							</a>
						)}
					</li>
				);
			})}
			{open === undefined ? null : (
				<PieceSheet
					onClose={() => setAbout(undefined)}
					piece={open}
					run={run}
					{...(open.state === "waiting" ? { line: whyWaits(open, all, busy, t) } : {})}
				/>
			)}
		</ul>
	);
}

/** Why a piece waits, in a few words. */
function whyWaits(
	{ after, wait }: Task,
	all: readonly Task[],
	busy: string,
	t: Translator<(typeof messages)["namespace"], MessagesOf<typeof messages>>,
): string {
	const before = all.filter((one) => after.includes(one.id) && one.state !== "done").map((one) => one.title);
	if (before.length > 0) return t("waitsFor", before.join(", "));
	if (wait !== "" && wait !== CALM) return wait;
	return busy !== "" ? t("busy", busy) : t(wait === CALM ? "calm" : "soon");
}

/** What waits for the person's yes: one card, and one press for all of it. */
export function Proposed({
	pieces,
	all,
	run,
	start,
	pending,
	mark,
}: {
	readonly pieces: readonly Task[];
	readonly all: readonly Task[];
	readonly run: Run | undefined;
	readonly start: () => void;
	readonly pending: boolean;
	readonly mark: Readonly<Record<`data-${string}`, string>>;
}) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.asks}>
			<Pieces all={all} pieces={pieces} run={run} />
			{run === undefined ? null : (
				<div className={`${styles.answers} ${styles.startAll}`}>
					<Button {...mark} hierarchy="primary" onClick={start} pending={pending}>
						{t("startAll", pieces.length)}
					</Button>
				</div>
			)}
		</div>
	);
}

/** Sessions the person began on their own. */
export function Others({ others }: { readonly others: readonly Other[] }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	if (others.length === 0) return null;
	return (
		<ul className={styles.rows}>
			{others.map(({ session, name, state, failed, at }) => (
				<li className={state === "needs" ? styles.asks : undefined} data-tung-other={session} key={session}>
					<Row
						time={<TimeAgo at={at} className={styles.when} />}
						line={
							failed ? (
								<span className={styles.said}>{t("failed")}</span>
							) : (
								<DoingLine session={session} working={state === "working"} />
							)
						}
						mood={failed ? "failed" : state === "working" ? "working" : "wants"}
						name={name}
						session={session}
						to={links.href({ kind: "workspace", workspace: session })}
					/>
				</li>
			))}
		</ul>
	);
}

function Piece({
	piece,
	all,
	run,
	busy,
}: {
	readonly piece: Task;
	readonly all: readonly Task[];
	readonly run: Run | undefined;
	readonly busy: string;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(run);
	const [more, setMore] = useState(false);
	const { id, title, state, session, note, at, trouble, request } = piece;
	const line = (() => {
		switch (state) {
			case "working":
				if (piece.proof === "trying") return t("trying");
				return session === null ? t("starting") : <DoingLine session={session} working />;
			case "waiting":
				return whyWaits(piece, all, busy, t);
			case "proposed":
				return aboutOf(piece);
			case "needs":
				return trouble === "asks" ? t("asksFor") : note;
			default:
				return note;
		}
	})();
	const waits = state === "needs" || state === "review";
	return (
		<li className={waits ? styles.asks : undefined} data-state={state} data-tung-piece={id}>
			<Row
				acts={
					<>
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
					</>
				}
				time={
					state === "working" || state === "done" ? (
						<span className={`${styles.when} ${styles.signed}`}>
							<ProofSign piece={piece} />
							<Worked piece={piece} />
						</span>
					) : state === "proposed" || state === "waiting" ? null : (
						<TimeAgo at={at as EpochMs} className={styles.when} />
					)
				}
				done={state === "done"}
				line={typeof line === "string" ? <span className={styles.said}>{line}</span> : line}
				mood={moodOf(state)}
				name={title}
				session={session}
				to={session === null ? () => setMore(true) : links.href({ kind: "workspace", workspace: session })}
			/>
			{!waits || run === undefined || session === null ? null : request !== "" ? (
				<div className={styles.request}>
					<Asked request={request as RequestId} />
				</div>
			) : trouble === "failed" ? (
				<div className={styles.answers}>
					<Button
						data-tung-piece-act="tryAgain"
						hierarchy="secondary"
						onClick={() => void action.run((ctx) => run.goOn({ task: id }, ctx))}
						pending={action.pending}
					>
						{t("tryAgain")}
					</Button>
				</div>
			) : state === "needs" ? (
				<Answer action={action} piece={piece} run={run} />
			) : state === "review" ? (
				<div className={styles.answers}>
					<Button
						data-tung-piece-act="push"
						hierarchy="secondary"
						onClick={() => void action.run((ctx) => run.land({ task: id }, ctx))}
						pending={action.pending}
					>
						{t("push")}
					</Button>
				</div>
			) : null}
			<ErrorLine text={action.error} />
			{more ? (
				<PieceSheet
					onClose={() => setMore(false)}
					piece={piece}
					run={run}
					{...(state === "waiting" ? { line: whyWaits(piece, all, busy, t) } : {})}
				/>
			) : null}
		</li>
	);
}

/** The one press a row offers in its state. A phone has it in the piece's sheet. */
function Act({ piece, run, action }: { readonly piece: Task; readonly run: Run; readonly action: Action }) {
	const { t } = useMessages(messages);
	const { id: task, state } = piece;
	if (state === "working")
		return (
			<IconButton
				aria-label={`${t("stop")}: ${piece.title}`}
				data-tung-piece-act="stop"
				density="compact"
				disabled={action.pending}
				hierarchy="tertiary"
				onClick={() => void action.run((ctx) => run.stop({ task }, ctx))}
				title={t("stop")}
			>
				<StopCircleIcon />
			</IconButton>
		);
	if (state !== "proposed" && state !== "stopped") return null;
	const name = state === "proposed" ? "start" : "goOn";
	return (
		<Button
			data-tung-piece-act={name}
			density="compact"
			hierarchy="secondary"
			onClick={() =>
				void action.run((ctx) => (name === "start" ? run.start({ task }, ctx) : run.goOn({ task }, ctx)))
			}
			pending={action.pending}
		>
			{t(name)}
		</Button>
	);
}

/** What its session asks for through Pi itself, with Pi's own form: answered here as it would be there. */
function Asked({ request }: { readonly request: RequestId }) {
	return <RequestSheet state={useRequest(request)} />;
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
						autoFocus={piece.options.length > 0}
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
				<Button className={styles.quiet} hierarchy="tertiary" onClick={() => setOwn(true)}>
					{t("otherAnswer")}
				</Button>
			)}
		</div>
	);
}
