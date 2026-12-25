// The project's work inside a conversation: the pieces a start split off as live cards, what a piece was told and the
// news of the others in few words, and the way back to what waits on the person.
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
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
import type { ReactNode } from "react";
import { type Given, type News, type TasksId, TasksKind, type ToldTo, type Woke } from "./contract.ts";
import { Face } from "./face.tsx";
import { messages } from "./messages.ts";
import { Pictures } from "./pictures.tsx";
import { Compact, Pieces, Proposed } from "./pieces.tsx";
import { Quiet, useAll } from "./quiet.tsx";
import { QuietLine } from "./quiet-line.tsx";
import styles from "./work.module.css";

const STARTED = ["tasks", "outlook"] as const;
const TASKS = ["tasks"] as const;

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

function Started({ call }: { readonly call: ItemCall }) {
	const { list, ids } = (call.subject ?? {}) as { readonly list?: TasksId; readonly ids?: readonly number[] };
	if (list === undefined || ids === undefined) return null;
	return <StartedPieces call={call} ids={ids} list={list} />;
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
		<div className={styles.here} data-tung-started="">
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
	const { title, brief } = entry.data;
	return (
		<QuietLine
			committed={committed}
			icon={<TaskAltIcon />}
			mark={{ "data-tung-given": "" }}
			session={session}
			stays
			words={title}
		>
			<p className={styles.brief}>{brief}</p>
		</QuietLine>
	);
}

type Line = News["lines"][number];

/**
 * The news of some pieces. The agent hears it and says what matters: here stands only a question, as long as it is open,
 * and the pictures of what is done. With Pi's Detail level high, a line for each.
 */
export function NewsSaid({ entry, session }: EntryRendererProps<News>) {
	const { list, lines } = entry.data;
	const where = session as string as WorkspaceId;
	return list !== undefined && lines.some(({ what }) => what === "needs" || what === "asks") ? (
		<LiveNews lines={lines} list={list as TasksId} where={where} />
	) : (
		<NewsOf asked={NONE} lines={lines} where={where} />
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
	const hold = useThing(TasksKind, where, list, TASKS);
	const tasks = hold.kind === "ready" ? hold.held.data.tasks : [];
	const run = hold.kind === "ready" ? hold.held.can.run : undefined;
	const asked = new Map<Line, ReactNode>();
	for (const line of lines) {
		// As it was asked then: what it asks later stands where that came. One that failed is the agent's to sort out.
		const piece = tasks.find(({ id, state, at }) => id === line.task && state === "needs" && at === line.at);
		if (piece === undefined || piece.trouble === "failed") continue;
		asked.set(
			line,
			<div className={styles.here} data-tung-asked={piece.id} key={line.title}>
				<Pieces all={tasks} pieces={[piece]} run={run} />
			</div>,
		);
	}
	return <NewsOf asked={asked} lines={lines} where={where} />;
}

function NewsOf({
	lines,
	asked,
	where,
}: {
	readonly lines: readonly Line[];
	readonly asked: ReadonlyMap<Line, ReactNode>;
	readonly where: WorkspaceId;
}) {
	const { t } = useMessages(messages);
	const all = useAll();
	const pictures = lines.filter((line) => (line.pictures?.length ?? 0) > 0);
	return (
		<Quiet shows={asked.size + pictures.length > 0} turn>
			<div className={styles.newsAll} data-tung-news="">
				<div
					className={styles.noted}
					data-tung-all={all ? "" : undefined}
					data-quiet-line={all && asked.size + pictures.length === 0 ? "" : undefined}
				>
					{lines.length === 0 ? <Noted icon={<HistoryIcon />}>{t("woke")}</Noted> : null}
					{lines.map((line) =>
						asked.has(line) ? null : <NewsLine key={`${line.title}${line.what}`} line={line} />,
					)}
				</div>
				{lines.map((line) => asked.get(line))}
				{pictures.map((line) => (
					<Pictures key={line.title} pictures={line.pictures ?? []} title={line.title} where={where} />
				))}
			</div>
		</Quiet>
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
	const all = useAll();
	const { why, at } = entry.data;
	return (
		<Quiet shows={false} turn>
			<div className={styles.newsAll} data-quiet-line={all ? "" : undefined} data-tung-woke="">
				<div className={styles.noted}>
					<Noted icon={<HistoryIcon />}>
						{t("woke")} · {t("clock", at)}
						{why === "" ? "" : ` · ${why}`}
					</Noted>
				</div>
			</div>
		</Quiet>
	);
}

/** What the project's conversation said to a piece's session: its agent's to read. What it does about it is its work. */
export function ToldSaid({ entry }: EntryRendererProps<ToldTo>) {
	const all = useAll();
	return (
		<Quiet shows={false} turn={false}>
			<div className={styles.newsAll} data-quiet-line={all ? "" : undefined} data-tung-told="">
				<div className={styles.noted}>
					<Noted icon={<ChatBubbleIcon />}>{entry.data.text}</Noted>
				</div>
			</div>
		</Quiet>
	);
}

/** In the row under the box of the project's conversation: how many of its pieces wait on the person, and the way to them. */
export function WaitingHere({ where }: ComposerButtonProps) {
	return where.session === undefined ? null : <WaitingOf session={sessionOf(where.workspace)} />;
}

const INFO = ["info"] as const;
const WORK = ["tasks", "conversation"] as const;

function WaitingOf({ session }: { readonly session: ReturnType<typeof sessionOf> }) {
	const lists = useThings(session, { kind: TasksKind });
	const place = useWorkspace(session, INFO);
	const parent = place.kind === "ready" ? place.held.data.info.parent : null;
	const list = lists.kind === "ready" ? lists.rows.find((row) => row.from === parent) : undefined;
	if (list === undefined || parent === null) return null;
	return <Waiting list={list.thing as TasksId} project={parent} session={session} />;
}

function Waiting({
	list,
	session,
	project,
}: {
	readonly list: TasksId;
	readonly session: ReturnType<typeof sessionOf>;
	readonly project: WorkspaceId;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const hold = useThing(TasksKind, session, list, WORK);
	if (hold.kind !== "ready") return null;
	const { tasks, conversation } = hold.held.data;
	if (conversation !== session) return null;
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
