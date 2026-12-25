// The project's work inside a conversation: the pieces a start split off as live cards, what a piece was told and the
// news of the others in few words, and the way back to what waits on the person. What isn't the person's to read is a grey
// line, and marked for Studio, which has it take no room (`data-quiet-…`: its README, "For other plugins").
import { Message } from "@earendil-works/elanor-react";
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	ChatBubbleIcon,
	CheckIcon,
	ErrorLine,
	HistoryIcon,
	TaskAltIcon,
	useAction,
	useLinks,
	useMessages,
	useThing,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import type {
	CardCall,
	ComposerButtonProps,
	EntryRendererProps,
	ItemCall,
	Label,
	ToolCard,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useContext, useMemo } from "react";
import { type TasksId, TasksKind } from "./contract.ts";
import { DecisionCard } from "./decision.tsx";
import { openOf } from "./decisions.ts";
import type { Decided, Given, News, ToldTo, Woke } from "./entries.ts";
import { Face } from "./face.tsx";
import { messages } from "./messages.ts";
import { OnHome } from "./on-home.ts";
import { Pictures } from "./pictures.tsx";
import { Compact, Pieces, Proposed } from "./pieces.tsx";
import { unpacked } from "./proof.ts";
import { QuietLine } from "./quiet-line.tsx";
import { WayBack } from "./way-back.tsx";
import styles from "./work.module.css";

const STARTED = ["tasks", "outlook"] as const;
const ASKED = ["tasks", "decisions"] as const;

/** How many pieces a call splits off, as the model gave them. */
function countOf({ args }: CardCall): number {
	const given = args.kind === "object" ? args.value.pieces : undefined;
	return Array.isArray(given) ? given.length : 1;
}

export const startCard: ToolCard = {
	describe: (call): Label => ({ kind: "agent", verb: messages.message("cardStarted", countOf(call)) }),
	running: (call): Label => ({ kind: "agent", verb: messages.message("cardStarting", countOf(call)) }),
	summary: (count) => ({ message: messages.message("cardStarted", count), count }),
	standalone: true,
	item: Started,
};

/** Its card is the request Pi puts there: the call is a step as any. */
export const needCard: ToolCard = {
	describe: (): Label => ({ kind: "agent", verb: messages.message("cardAsked") }),
	running: (): Label => ({ kind: "agent", verb: messages.message("cardAsking") }),
	input: () => null,
	detail: () => null,
	callDetail: () => null,
};

function Started({ call }: { readonly call: ItemCall }) {
	const { list, ids } = (call.subject ?? {}) as { readonly list?: TasksId; readonly ids?: readonly number[] };
	if (list === undefined || ids === undefined) return null;
	return <StartedPieces call={call} ids={ids} list={list} />;
}

/** The pictures the conversation shows with its answer. */
export const showCard: ToolCard = {
	describe: (): Label => ({ kind: "agent", verb: messages.message("cardShowed") }),
	running: (): Label => ({ kind: "agent", verb: messages.message("cardShowing") }),
	standalone: true,
	item: ({ call }) => <Showed card={call.subject} />,
};

function Showed({ card }: { readonly card: unknown }) {
	const shown = useMemo(() => unpacked(card), [card]);
	return <Pictures shown={shown} />;
}

function StartedPieces({
	call,
	list,
	ids,
}: {
	readonly call: ItemCall;
	readonly list: TasksId;
	readonly ids: readonly number[];
}) {
	// The project's work comes down to its sessions.
	const hold = useThing(TasksKind, call.session, list, STARTED);
	const action = useAction(hold.kind === "ready" ? hold.held.can.run : undefined);
	if (hold.kind !== "ready") return null;
	const { tasks, outlook } = hold.held.data;
	const { run } = hold.held.can;
	const pieces = tasks.filter(({ id }) => ids.includes(id));
	const proposed = pieces.filter(({ state }) => state === "proposed");
	const startAll = () =>
		action.run(async (ctx) => {
			for (const { id } of proposed) await run?.start({ task: id }, ctx);
		});
	const others = pieces.filter(({ state }) => state !== "proposed");
	return (
		<div className={styles.here} data-quiet-keeps="" data-tung-started="">
			{proposed.length === 0 ? null : (
				<Proposed
					all={tasks}
					mark={{ "data-tung-start-all": "" }}
					pending={action.pending}
					pieces={proposed}
					run={run}
					start={() => void startAll()}
				/>
			)}
			{others.length === 0 ? null : (
				// It changes in place, so nothing has to be said of it. A question stands where it was asked, further down.
				<Compact all={tasks} busy={outlook.busy} pieces={others} run={run} />
			)}
			<ErrorLine text={action.error} />
		</div>
	);
}

/** A piece's first message: its own words, not what every session is told. Whoever opens the session has its name above. */
export function GivenSaid({ entry, committed, session }: EntryRendererProps<Given>) {
	const { t } = useMessages(messages);
	const { title, brief } = entry.data;
	return (
		<QuietLine
			after={committed === undefined ? t("waits") : <Message.Time />}
			icon={<TaskAltIcon />}
			id={committed === undefined ? undefined : `${session}:${committed.id}`}
			mark={{ "data-tung-given": "" }}
			stays
			words={title}
		>
			<p className={styles.brief}>{brief}</p>
		</QuietLine>
	);
}

type Line = News["lines"][number];

/**
 * The news of some pieces: a line for each. The agent hears it and says what matters, so with Studio only a question
 * stands here, as long as it is open.
 */
export function NewsSaid({ entry, session }: EntryRendererProps<News>) {
	const { list, lines } = entry.data;
	const where = session as string as WorkspaceId;
	return list !== undefined && lines.some(({ what }) => what === "needs" || what === "asks") ? (
		<LiveNews lines={lines} list={list as TasksId} where={where} />
	) : (
		<NewsOf asked={NONE} lines={lines} />
	);
}

const NONE: ReadonlyMap<Line, ReactNode> = new Map();

function LiveNews({
	list,
	lines,
	where,
}: {
	readonly list: TasksId;
	readonly lines: readonly Line[];
	readonly where: WorkspaceId;
}) {
	const hold = useThing(TasksKind, where, list, ASKED);
	const tasks = hold.kind === "ready" ? hold.held.data.tasks : [];
	const decisions = hold.kind === "ready" ? hold.held.data.decisions : [];
	const run = hold.kind === "ready" ? hold.held.can.run : undefined;
	const asked = new Map<Line, ReactNode>();
	for (const line of lines) {
		// A question stands as its card, and its answer in the same place.
		const decision = decisions.find(({ task, at }) => task === line.task && at === line.at);
		if (decision !== undefined) {
			asked.set(
				line,
				<div className={styles.here} data-quiet-keeps="" data-tung-asked={decision.task} key={decision.id}>
					<DecisionCard by id={decision.id} list={list} where={where} />
				</div>,
			);
			continue;
		}
		// As it was asked then: what it asks later stands where that came. One that failed is the agent's to sort out.
		const piece = tasks.find(({ id, state, at }) => id === line.task && state === "needs" && at === line.at);
		if (piece === undefined || piece.trouble === "failed") continue;
		asked.set(
			line,
			<div className={styles.here} data-quiet-keeps="" data-tung-asked={piece.id} key={line.title}>
				<Pieces all={tasks} pieces={[piece]} run={run} />
			</div>,
		);
	}
	return <NewsOf asked={asked} lines={lines} />;
}

function NewsOf({ lines, asked }: { readonly lines: readonly Line[]; readonly asked: ReadonlyMap<Line, ReactNode> }) {
	const { t } = useMessages(messages);
	const news = lines.filter((line) => !asked.has(line));
	return (
		<div className={styles.newsAll} data-quiet-turn="" data-tung-news="">
			{news.length === 0 && lines.length > 0 ? null : (
				<div className={styles.noted} data-quiet-line="">
					{lines.length === 0 ? <Noted icon={<HistoryIcon />}>{t("woke")}</Noted> : null}
					{news.map((line) => (
						<NewsLine key={`${line.title}${line.what}`} line={line} />
					))}
				</div>
			)}
			{lines.map((line) => asked.get(line))}
		</div>
	);
}

const WORDS = { done: "newsDone", needs: "newsNeeds", failed: "newsFailed", asks: "newsAsks" } as const;

function NewsLine({ line: { title, what, session } }: { readonly line: Line }) {
	const { t } = useMessages(messages);
	const icon =
		session !== undefined ? (
			<Face done={what === "done"} mood="asleep" session={session} size={16} />
		) : what === "done" ? (
			<CheckIcon />
		) : (
			<ChatBubbleIcon />
		);
	return <Noted icon={icon}>{t(WORDS[what], title)}</Noted>;
}

/** One small grey line. */
function Noted({ icon, children }: { readonly icon: ReactNode; readonly children: ReactNode }) {
	return (
		<div className={styles.news}>
			{icon}
			<span>{children}</span>
		</div>
	);
}

/** The conversation looked after the work by itself, or was told something by the project: not the person's to read. */
export function WokeSaid({ entry }: EntryRendererProps<Woke>) {
	const { t } = useMessages(messages);
	const { why, at } = entry.data;
	return (
		<div className={styles.newsAll} data-quiet-line="" data-quiet-turn="" data-tung-woke="">
			<div className={styles.noted}>
				<Noted icon={<HistoryIcon />}>
					{t("woke")} · {t("clock", at)}
					{why === "" ? "" : ` · ${why}`}
				</Noted>
			</div>
		</div>
	);
}

/** What the project's conversation said to a piece's session: its agent's to read. What it does about it is its work. */
export function ToldSaid({ entry }: EntryRendererProps<ToldTo>) {
	return (
		<div className={styles.newsAll} data-quiet-line="" data-tung-told="">
			<div className={styles.noted}>
				<Noted icon={<ChatBubbleIcon />}>{entry.data.text}</Noted>
			</div>
		</div>
	);
}

/** The answer to a decision as who asked hears it: its card says it already. */
export function DecidedSaid({ entry }: EntryRendererProps<Decided>) {
	const { t } = useMessages(messages);
	const { question, answer } = entry.data;
	return (
		<div className={styles.newsAll} data-quiet-line="">
			<div className={styles.noted}>
				<Noted icon={<CheckIcon />}>
					{question} · {answer === "" ? t("leftToPi") : answer}
				</Noted>
			</div>
		</div>
	);
}

/** In the row under the box: the way back to an open decision, else how many of the project's pieces wait on the person. */
export function WaitingHere({ where }: ComposerButtonProps) {
	return useContext(OnHome) || where.session === undefined ? null : (
		<WaitingOf conversation={where.conversation} session={sessionOf(where.workspace)} />
	);
}

const INFO = ["info"] as const;
const WORK = ["tasks", "conversation", "decisions"] as const;

type Here = { readonly session: ReturnType<typeof sessionOf>; readonly conversation: ConversationKey | undefined };

function WaitingOf({ session, conversation }: Here) {
	const lists = useThings(session, { kind: TasksKind });
	const place = useWorkspace(session, INFO);
	const parent = place.kind === "ready" ? place.held.data.info.parent : null;
	const list = lists.kind === "ready" ? lists.rows.find((row) => row.from === parent) : undefined;
	if (list === undefined || parent === null) return null;
	return <Waiting conversation={conversation} list={list.thing as TasksId} project={parent} session={session} />;
}

function Waiting({
	list,
	session,
	project,
	conversation: at,
}: Here & { readonly list: TasksId; readonly project: WorkspaceId }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const hold = useThing(TasksKind, session, list, WORK);
	if (hold.kind !== "ready") return null;
	const { tasks, conversation, decisions } = hold.held.data;
	const { run } = hold.held.can;
	const leads = (conversation as string | null) === session;
	const open = openOf(decisions).filter((one) => one.told && (leads || (one.session as string) === session));
	// One thing at a time: a decision has its own way back, and what else waits is said once none is open.
	if (open.length > 0)
		return run === undefined || at === undefined ? null : (
			<WayBack conversation={at} decisions={open} list={list} run={run} session={session} />
		);
	if (!leads) return null;
	const count = tasks.filter(({ state }) => state === "needs" || state === "proposed").length;
	if (count === 0) return null;
	return (
		<a
			className={styles.waiting}
			data-tung-waiting={count}
			href={links.href({ kind: "workspace", workspace: project })}
		>
			{t("waitingOnYou", count)}
		</a>
	);
}
