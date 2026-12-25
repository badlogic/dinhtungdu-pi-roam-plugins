// The project's work inside a conversation: the pieces a start split off as live cards, what a piece was told and the
// news of the others in few words, and the way back to what waits on the person.
import { Button, Chip } from "@earendil-works/elanor-react";
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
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
import { messages } from "./messages.ts";
import { Pieces } from "./pieces.tsx";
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
	const { t } = useMessages(messages);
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
	return (
		<div className={styles.here} data-tung-started="">
			{run === undefined || proposed.length < 2 ? null : (
				<div className={styles.startAll}>
					<Button
						data-tung-start-all=""
						density="compact"
						hierarchy="primary"
						onClick={() => void startAll()}
						pending={action.pending}
					>
						{t("startAll", proposed.length)}
					</Button>
				</div>
			)}
			<ErrorLine text={action.error} />
			<Pieces all={tasks} pieces={pieces} run={run} />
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
			{entry.data.lines.map(({ title, what }) => (
				<li key={title}>{t(what === "needs" ? "newsNeeds" : "newsDone", title)}</li>
			))}
		</ul>
	);
}

/** Under the box of the project's conversation: how many of its pieces wait on the person, and the way to them. */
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
	if (hold.kind !== "ready" || hold.held.data.conversation !== session) return null;
	const count = hold.held.data.tasks.filter(({ state }) => state === "needs" || state === "proposed").length;
	if (count === 0) return null;
	return (
		<Chip.Root
			className={styles.chip}
			data-tung-waiting={count}
			render={<a href={links.href({ kind: "workspace", workspace: project })}>{t("waitingOnYou", count)}</a>}
			variant="soft"
		/>
	);
}
