// A project's home: Pi's start screen, but its box is the project's one conversation, with the last thing said there in
// it. Under it, all that goes on in the project, what waits on the person first.
import { Button, Heading, IconButton } from "@earendil-works/elanor-react";
import { sessionOf, uuidv7, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import {
	ChevronRightIcon,
	ErrorLine,
	FolderIcon,
	PiMark,
	SettingsIcon,
	useAction,
	useHeld,
	useLinks,
	useMessages,
	useSheet,
	useThing,
	useThings,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useNearestDefaults, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { Composer, type ComposerPart, TranscriptColumn, WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type Task, type TaskState, type TasksId, TasksKind } from "./contract.ts";
import { DecisionCard } from "./decision.tsx";
import { openOf } from "./decisions.ts";
import { doingOf, isByItself, lastSaid } from "./doing.ts";
import { useDoingWords } from "./doing-line.tsx";
import { messages } from "./messages.ts";
import { useOthers } from "./others.ts";
import { Others, Pieces, Proposed, type Run } from "./pieces.tsx";
import { SettingsSheet } from "./settings.tsx";
import styles from "./work.module.css";

export const HOME_READ = ["info"] as const;
const WORK_READ = ["tasks", "settings", "conversation", "outlook", "decisions"] as const;

/** The groups under the box, what the person has to do something about first. */
const GROUPS: readonly TaskState[] = ["needs", "proposed", "review", "working", "waiting", "stopped", "done"];
const LOOKED_AT: readonly TaskState[] = ["working", "waiting"];
/** How many of those done show at first. */
const FEW = 5;

export function HomeScreen({ workspace, held }: Pick<WorkspaceViewProps<typeof HOME_READ>, "workspace" | "held">) {
	const lists = useThings(workspace, { kind: TasksKind });
	const list = lists.kind === "ready" ? lists.rows.find((row) => row.from === null) : undefined;
	if (lists.kind === "failed") return <ErrorLine text={lists.error} />;
	return list === undefined ? null : (
		<Work list={list.thing as TasksId} name={held.data.info.name} workspace={workspace} />
	);
}

function Work({
	workspace,
	name,
	list,
}: {
	readonly workspace: WorkspaceId;
	readonly name: string;
	readonly list: TasksId;
}) {
	const { t } = useMessages(messages);
	const hold = useThing(TasksKind, workspace, list, WORK_READ);
	const data = hold.kind === "ready" ? hold.held.data : undefined;
	const others = useOthers(workspace, data?.tasks ?? NONE, data?.conversation ?? null);
	const sheet = useSheet();
	const run = hold.kind === "ready" ? hold.held.can.run : undefined;
	const entrust = hold.kind === "ready" ? hold.held.can.entrust : undefined;
	const action = useAction(run);
	const [all, setAll] = useState(false);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (data === undefined) return null;
	const { tasks, settings, conversation, outlook } = data;
	const decisions = openOf(data.decisions);
	/** Whether the piece's question stands over the rest as a decision. */
	const asks = ({ id, state, trouble }: Task) =>
		state === "needs" && trouble === "" && decisions.some(({ task }) => task === id);
	const groups = GROUPS.map((state) => {
		const pieces = tasks.filter((task) => task.state === state && !asks(task));
		return {
			state,
			pieces: state === "waiting" || state === "proposed" ? pieces : pieces.sort((a, b) => b.at - a.at),
			others: others.filter((other) => other.state === state),
		};
	}).filter(({ pieces, others }) => pieces.length + others.length > 0);
	/** Where the next look is said: beside what is going on, once. */
	const looks = outlook.next === 0 ? undefined : groups.find(({ state }) => LOOKED_AT.includes(state))?.state;
	const begun = conversation !== null || groups.length > 0 || decisions.length > 0;
	const every = (does: "start" | "stop") => void action.run((ctx) => run?.[does]({ task: null }, ctx));
	return (
		<div
			className={styles.home}
			data-begun={begun ? "" : undefined}
			// Before anything has begun it is the project's start screen, and looks as whoever draws those has them.
			data-coding-project={begun ? undefined : workspace}
			data-tung-home={workspace}
		>
			<TranscriptColumn>
				<div className={styles.start} data-coding-start-composer={workspace}>
					<div className={styles.head}>
						<PiMark size={52} />
						<Heading level={2}>{t("ask")}</Heading>
						<span className={styles.where}>
							{t("workOn")}
							<FolderIcon />
							<strong>{name}</strong>
							{run === undefined ? null : (
								<IconButton
									aria-label={t("settings")}
									data-tung-home-settings=""
									density="compact"
									hierarchy="tertiary"
									onClick={() => sheet.open("work-settings")}
									title={t("settings")}
								>
									<SettingsIcon />
								</IconButton>
							)}
						</span>
					</div>
					{run === undefined ? null : conversation === null ? (
						<FirstWords run={run} workspace={workspace} />
					) : (
						<Talk key={conversation} session={conversation} />
					)}
				</div>
				<ErrorLine text={action.error} />
				{decisions.length === 0 ? null : (
					<section className={styles.group} data-tung-decisions={decisions.length}>
						<div className={styles.groupHead}>
							<h2 className={styles.heading}>{t("decisions", decisions.length)}</h2>
						</div>
						<div className={styles.decisions}>
							{decisions.map(({ id }) => (
								<DecisionCard by id={id} key={id} list={list} where={workspace} />
							))}
						</div>
					</section>
				)}
				{groups.map(({ state, pieces, others }) => (
					<section className={styles.group} data-tung-group={state} key={state}>
						<div className={styles.groupHead}>
							<h2 className={styles.heading}>{t(state)}</h2>
							{state !== looks ? null : (
								<span className={styles.looks} data-tung-next-look="">
									{t("next", t("clock", outlook.next))}
								</span>
							)}
							{state !== "working" || run === undefined || pieces.length < 2 ? null : (
								<Button
									className={styles.quiet}
									data-tung-group-act={state}
									density="compact"
									hierarchy="tertiary"
									onClick={() => every("stop")}
									pending={action.pending}
								>
									{t("stopAll")}
								</Button>
							)}
						</div>
						{state === "proposed" ? (
							<Proposed
								all={tasks}
								mark={{ "data-tung-group-act": state }}
								pending={action.pending}
								pieces={pieces}
								run={run}
								start={() => every("start")}
							/>
						) : (
							<Pieces
								all={tasks}
								busy={outlook.busy}
								pieces={state === "done" && !all ? pieces.slice(0, FEW) : pieces}
								run={run}
							/>
						)}
						<Others others={others} />
						{state === "done" && !all && pieces.length > FEW ? (
							<Button
								className={`${styles.quiet} ${styles.more}`}
								data-tung-more=""
								hierarchy="tertiary"
								onClick={() => setAll(true)}
							>
								{t("more")}
							</Button>
						) : null}
					</section>
				))}
				{outlook.looks.length === 0 ? null : (
					<details className={styles.looksBefore} data-tung-looks="">
						<summary>{t("looks")}</summary>
						<ul>
							{outlook.looks.toReversed().map(({ at, why }) => (
								<li key={at}>{t("clockWhy", t("clock", at), why)}</li>
							))}
						</ul>
					</details>
				)}
			</TranscriptColumn>
			{run !== undefined && sheet.isOpen("work-settings") ? (
				<SettingsSheet entrust={entrust} onClose={() => sheet.close()} run={run} settings={settings} />
			) : null}
		</div>
	);
}

const NONE: readonly Task[] = [];

/** The box before anything was said: the first words make the conversation. */
function FirstWords({ workspace, run }: { readonly workspace: WorkspaceId; readonly run: Run }) {
	const links = useLinks();
	const where = useMemo(() => ({ workspace }), [workspace]);
	const nearest = useNearestDefaults(workspace);
	const offered = useSessionModels(workspace, "new");
	const model = nearest.kind === "ready" ? nearest.defaults?.model : undefined;
	return (
		<Composer
			draft={`tung.tasks/${workspace}`}
			footer={
				<ModelPicker
					models={offered.kind === "ready" ? offered.rows : undefined}
					value={model ?? null}
					variant="ghost"
				/>
			}
			send={async (_parts, _how, context, handOver) => {
				const session = await run.talk({}, context);
				handOver?.(sessionOf(session));
				links.open({ kind: "workspace", workspace: session });
			}}
			slots={SLOTS}
			where={where}
		/>
	);
}

/** What the box takes here: no buttons of a session's row, they are in the conversation itself. */
const SLOTS: readonly ComposerPart["slot"][] = ["controls", "suggestions", "attach"];

const MAIN = ["main"] as const;

function Talk({ session }: { readonly session: WorkspaceId }) {
	const agent = useSessionAgent(sessionOf(session), MAIN);
	const main = agent.kind === "ready" ? agent.held.data.main : null;
	return main === null || main === undefined ? null : <Box conversation={main} session={session} />;
}

const VIEW = ["view"] as const;
/** How long a message waits for its conversation to be reached (ms). */
const REACHED = 20_000;

/** The conversation's box: what was said there last opens it, and what is sent goes there and opens it. */
function Box({ session, conversation }: { readonly session: WorkspaceId; readonly conversation: ConversationKey }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const words = useDoingWords();
	const feed = useHeld(AgentConversation, { session: sessionOf(session), conversation }, VIEW);
	const view = feed.kind === "ready" ? feed.held.data.view : null;
	const now = useMemo(() => doingOf(view), [view]);
	const last = useMemo(() => lastSaid(view), [view]);
	const working = feed.kind === "ready" && now?.kind !== "said" && !isByItself(view);
	const said = working ? words(now) : now?.kind === "said" ? now.text : last;
	const send = feed.kind === "ready" ? feed.held.can.send : undefined;
	// Who writes at once, before the conversation is here, waits for it with their message: it is no error.
	const latest = useRef(send);
	useEffect(() => {
		latest.current = send;
	}, [send]);
	const where = useMemo(
		() => ({ workspace: session, session: sessionOf(session), conversation }),
		[session, conversation],
	);
	const href = links.href({ kind: "workspace", workspace: session });
	const header = useMemo(
		() => (
			<Last href={href} label={t("openConversation", said)}>
				{working ? <WorkingMark working /> : null}
				<span className={styles.lastWords}>{said}</span>
				<ChevronRightIcon />
			</Last>
		),
		[said, href, t, working],
	);
	const footer = useMemo(() => <Model conversation={conversation} session={session} />, [conversation, session]);
	return (
		<div className={styles.box} data-tung-box="">
			<Composer
				draft={`${session}/${conversation}`}
				footer={footer}
				header={header}
				send={async (parts, { whenBusy }, context) => {
					for (const from = Date.now(); latest.current === undefined && Date.now() - from < REACHED; )
						await new Promise((resolve) => setTimeout(resolve, 50));
					if (latest.current === undefined) throw new Error(t("notReached"));
					await latest.current.submit({ parts: [...parts], whenBusy, requestId: uuidv7() }, context);
					links.open({ kind: "workspace", workspace: session });
				}}
				slots={SLOTS}
				where={where}
			/>
		</div>
	);
}

/** The last words, in the field's own frame: the field makes them as much room as they are high. */
function Last({
	href,
	label,
	children,
}: {
	readonly href: string;
	readonly label: string;
	readonly children: ReactNode;
}) {
	const link = useRef<HTMLAnchorElement>(null);
	useLayoutEffect(() => {
		const at = link.current;
		// Found from here: a ref of what is around isn't set yet as this first runs.
		const box = at?.closest<HTMLElement>("[data-tung-box]");
		if (at === null || box === null || box === undefined) return;
		const fit = () => {
			box.style.setProperty("--tung-last", `${at.offsetHeight}px`);
			// The chevron over the arrow that sends, wherever the look in use has that.
			const send = box.querySelector("[data-composer-send]")?.getBoundingClientRect();
			if (send === undefined || send.width === 0) return;
			const middle = Math.abs(at.getBoundingClientRect().right - (send.left + send.right) / 2);
			at.style.setProperty("--tung-send", `${middle}px`);
		};
		fit();
		const resized = new ResizeObserver(fit);
		resized.observe(at);
		return () => resized.disconnect();
	}, []);
	return (
		<a aria-label={label} className={styles.last} data-tung-conversation="" href={href} ref={link}>
			{children}
		</a>
	);
}

const NO_READ = [] as const;
const CHOICE = ["model"] as const;

/** The conversation's model, as its own box shows it. */
function Model({ session, conversation }: { readonly session: WorkspaceId; readonly conversation: ConversationKey }) {
	const id = sessionOf(session);
	const agent = useSessionAgent(id, NO_READ);
	const configure = agent.kind === "ready" ? agent.held.can.configure : undefined;
	const choice = useHeld(ConversationChoice, { session: id, conversation }, CHOICE);
	const offered = useSessionModels(id, "own");
	const action = useAction(configure);
	return (
		<ModelPicker
			models={choice.kind === "ready" && offered.kind === "ready" ? offered.rows : undefined}
			onChange={
				configure === undefined
					? undefined
					: (model) => void action.run((ctx) => configure.setModel({ conversation, model }, ctx))
			}
			value={(choice.kind === "ready" ? choice.held.data.model : null) ?? null}
			variant="ghost"
		/>
	);
}
