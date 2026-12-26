// A project's home: Pi's start screen, but its box is the project's one conversation, with the last thing said there in
// it. Under it, all that goes on in the project, what waits on the person first.
import { Button, Heading, IconButton } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ChevronRightIcon,
	ErrorLine,
	FolderIcon,
	PiMark,
	SettingsIcon,
	useAction,
	useMessages,
	useSheet,
	useThing,
	useThings,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { AttachDrop, type SessionComposerHandle, TranscriptColumn } from "@earendil-works/pi-roam/v1/web/transcript";
import { useRef, useState } from "react";
import { type TasksId, TasksKind } from "./contract.ts";
import { DecisionCard } from "./decision.tsx";
import { openOf } from "./decisions.ts";
import { FirstWords } from "./first-words.tsx";
import { messages } from "./messages.ts";
import { useOthers } from "./others.ts";
import { Others, Pieces, Proposed } from "./pieces.tsx";
import { PlaceCommands } from "./place-commands.tsx";
import { SettingsSheet } from "./settings.tsx";
import type { Task, TaskState } from "./shapes.ts";
import { TalkBox } from "./talk-box.tsx";
import styles from "./work.module.css";

export const HOME_READ = ["info"] as const;
const WORK_READ = ["tasks", "settings", "conversation", "outlook", "decisions"] as const;

/** The groups under the box, what the person has to do something about first. */
const GROUPS: readonly TaskState[] = ["needs", "proposed", "review", "working", "waiting", "stopped", "done"];
const LOOKED_AT: readonly TaskState[] = ["working", "waiting"];
/** How many of those done show at first. */
const FEW = 5;

export function HomeScreen({ workspace, held }: Pick<WorkspaceViewProps<typeof HOME_READ>, "workspace" | "held">) {
	// Read at once, not only when the list has come: Pi takes what isn't read in time for not needed, and says so.
	const { name } = held.data.info;
	const lists = useThings(workspace, { kind: TasksKind });
	const list = lists.kind === "ready" ? lists.rows.find((row) => row.from === null) : undefined;
	if (lists.kind === "failed") return <ErrorLine text={lists.error} />;
	return list === undefined ? null : <Work list={list.thing as TasksId} name={name} workspace={workspace} />;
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
	const composer = useRef<SessionComposerHandle>(null);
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
	const first = run === undefined ? null : <FirstWords composer={composer} run={run} workspace={workspace} />;
	const every = (does: "start" | "stop") => void action.run((ctx) => run?.[does]({ task: null }, ctx));
	return (
		<div
			className={styles.home}
			data-begun={begun ? "" : undefined}
			// Before anything has begun it is the project's start screen, and looks as whoever draws those has them.
			data-coding-project={begun ? undefined : workspace}
			data-tung-home={workspace}
		>
			<PlaceCommands place={workspace} />
			<AttachDrop to={composer}>
				<TranscriptColumn>
					<div className={styles.start} data-coding-start-composer={workspace}>
						<div className={styles.head}>
							<PiMark size={52} />
							{run === undefined ? null : <Heading level={2}>{t("ask")}</Heading>}
							<span className={styles.where}>
								{t("workOn")}
								<FolderIcon />
								<strong>{name}</strong>
								{run === undefined ? null : (
									<IconButton
										aria-label={t("settings")}
										className={styles.gear}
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
						{conversation !== null ? (
							<TalkBox composer={composer} instead={first} key={conversation} session={conversation} />
						) : (
							(first ?? <p className={styles.noBox}>{t("noBox")}</p>)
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
							<summary>
								{t("looks")}
								<ChevronRightIcon className={styles.turn} />
							</summary>
							<ul>
								{outlook.looks.toReversed().map(({ at, why }) => (
									<li key={at}>{t("clockWhy", t("clock", at), why)}</li>
								))}
							</ul>
						</details>
					)}
				</TranscriptColumn>
			</AttachDrop>
			{run !== undefined && sheet.isOpen("work-settings") ? (
				<SettingsSheet entrust={entrust} onClose={() => sheet.close()} run={run} settings={settings} />
			) : null}
		</div>
	);
}

const NONE: readonly Task[] = [];
