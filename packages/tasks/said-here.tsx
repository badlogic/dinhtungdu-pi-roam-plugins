// The project's work inside a conversation: the pieces a start split off as live cards, what a piece was told and the
// news of the others in few words, and the way back to what waits on the person.
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ChatBubbleIcon,
	CheckIcon,
	ErrorLine,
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
import { type Given, type News, type TasksId, TasksKind } from "./contract.ts";
import { Face } from "./face.tsx";
import { messages } from "./messages.ts";
import { Pieces, Proposed } from "./pieces.tsx";
import styles from "./work.module.css";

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
	const hold = useThing(TasksKind, call.session, list, TASKS);
	const action = useAction(hold.kind === "ready" ? hold.held.can.run : undefined);
	if (hold.kind !== "ready") return null;
	const { tasks } = hold.held.data;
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
			{others.length === 0 ? null : <Pieces all={tasks} pieces={others} run={run} />}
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

export function NewsSaid({ entry }: EntryRendererProps<News>) {
	const { t } = useMessages(messages);
	return (
		<ul className={styles.news} data-tung-news="">
			{entry.data.lines.map(({ title, what, session }) => (
				<li data-what={what} key={title}>
					{session !== undefined ? (
						<Face
							done={what === "done"}
							mood={what === "needs" ? "wants" : "asleep"}
							session={session}
							size={16}
						/>
					) : what === "needs" ? (
						<ChatBubbleIcon />
					) : (
						<CheckIcon />
					)}
					{t(what === "needs" ? "newsNeeds" : "newsDone", title)}
				</li>
			))}
		</ul>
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
