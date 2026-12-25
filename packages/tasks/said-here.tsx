// The project's work inside a conversation: the pieces a start split off as live cards, what a piece was told and the
// news of the others in few words, and the way back to what waits on the person.
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ChatBubbleIcon,
	CheckIcon,
	ErrorLine,
	HistoryIcon,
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
import { type Given, type News, type TasksId, TasksKind, type Woke } from "./contract.ts";
import { Face } from "./face.tsx";
import { messages } from "./messages.ts";
import { Pictures } from "./pictures.tsx";
import { Pieces, Proposed } from "./pieces.tsx";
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
				// A question stands with its answers where it was asked, further down.
				<Pieces all={tasks} busy={outlook.busy} pieces={others} plain run={run} />
			)}
			<ErrorLine text={action.error} />
		</div>
	);
}

/** A piece's first message: its own words, not what every session is told. */
export function GivenSaid({ entry }: EntryRendererProps<Given>) {
	const { title, brief } = entry.data;
	return (
		<div className={styles.given} data-tung-given="">
			<strong>{title}</strong>
			{brief === title ? null : <p className={styles.brief}>{brief}</p>}
		</div>
	);
}

type Line = News["lines"][number];

/** The news of some pieces: a line each, with the pictures one made; what waits on the person, as long as it does. */
export function NewsSaid({ entry, session }: EntryRendererProps<News>) {
	const { list, lines } = entry.data;
	if (lines.length === 0) return null;
	const where = session as string as WorkspaceId;
	return (
		<div className={styles.newsAll} data-tung-news="">
			{list !== undefined && lines.some(({ what }) => what !== "done") ? (
				<LiveNews lines={lines} list={list as TasksId} where={where} />
			) : (
				lines.map((line) => <NewsLine key={line.title} line={line} where={where} />)
			)}
		</div>
	);
}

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
	return lines.map((line) => {
		// As it was asked then: what it asks later stands where that came.
		const piece = tasks.find(({ id, state, at }) => id === line.task && state === "needs" && at === line.at);
		return piece === undefined ? (
			<NewsLine key={line.title} line={line} where={where} />
		) : (
			<div className={styles.here} data-tung-asked={piece.id} key={line.title}>
				<Pieces all={tasks} pieces={[piece]} run={run} />
			</div>
		);
	});
}

const WORDS = { done: "newsDone", needs: "newsNeeds", failed: "newsFailed", asks: "newsAsks" } as const;

function NewsLine({ line, where }: { readonly line: Line; readonly where: WorkspaceId }) {
	const { t } = useMessages(messages);
	const { title, what, session, pictures } = line;
	return (
		<div className={styles.news} data-what={what}>
			{session !== undefined ? (
				<Face done={what === "done"} mood="asleep" session={session} size={16} />
			) : what === "done" ? (
				<CheckIcon />
			) : (
				<ChatBubbleIcon />
			)}
			<span>{t(WORDS[what], title)}</span>
			{pictures === undefined ? null : <Pictures pictures={pictures} title={title} where={where} />}
		</div>
	);
}

/** The conversation looked after the work by itself: a line only where nothing else is there to read, and why at a press. */
export function WokeSaid({ entry }: EntryRendererProps<Woke>) {
	const { t } = useMessages(messages);
	return (
		<details className={styles.woke} data-tung-woke="">
			<summary>
				<HistoryIcon />
				{t("woke")}
				<time>{t("clock", entry.data.at)}</time>
			</summary>
			<p>{entry.data.why}</p>
		</details>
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
