// A project's home: the message box of its one conversation, with the last thing said there in it, and under it what the
// conversation has going, what waits on the person first.
import { Button, Heading, IconButton } from "@earendil-works/elanor-react";
import { sessionOf, uuidv7, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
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
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { Composer, type ComposerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { useMemo, useState } from "react";
import { type Task, type TaskState, type TasksId, TasksKind } from "./contract.ts";
import { lastSaid } from "./doing.ts";
import { messages } from "./messages.ts";
import { Pieces, type Run } from "./pieces.tsx";
import { SettingsSheet } from "./settings.tsx";
import styles from "./work.module.css";

export const HOME_READ = ["info"] as const;
const WORK_READ = ["tasks", "settings", "conversation"] as const;

/** The groups under the box, what the person has to do something about first. */
const GROUPS: readonly TaskState[] = ["needs", "proposed", "review", "working", "waiting", "stopped", "done"];
/** How many of those done show at first. */
const FEW = 5;

export function HomeScreen({ workspace, held }: Pick<WorkspaceViewProps<typeof HOME_READ>, "workspace" | "held">) {
	const { t } = useMessages(messages);
	const lists = useThings(workspace, { kind: TasksKind });
	const list = lists.kind === "ready" ? lists.rows.find((row) => row.from === null) : undefined;
	return (
		<div className={styles.home} data-tung-home={workspace}>
			<div className={styles.head}>
				<PiMark size={44} />
				<Heading level={1} size={3}>
					{t("ask")}
				</Heading>
				<span className={styles.where}>{held.data.info.name}</span>
			</div>
			<ErrorLine text={lists.kind === "failed" ? lists.error : undefined} />
			{list === undefined ? null : <Work list={list.thing as TasksId} workspace={workspace} />}
		</div>
	);
}

function Work({ workspace, list }: { readonly workspace: WorkspaceId; readonly list: TasksId }) {
	const { t } = useMessages(messages);
	const hold = useThing(TasksKind, workspace, list, WORK_READ);
	const sheet = useSheet();
	const run = hold.kind === "ready" ? hold.held.can.run : undefined;
	const action = useAction(run);
	const [all, setAll] = useState(false);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind !== "ready") return null;
	const { tasks, settings, conversation } = hold.held.data;
	const groups = GROUPS.map((state) => ({ state, pieces: tasks.filter((task) => task.state === state) }));
	const shown = ({ state, pieces }: { readonly state: TaskState; readonly pieces: readonly Task[] }) => {
		const sorted = state === "waiting" || state === "proposed" ? pieces : [...pieces].sort((a, b) => b.at - a.at);
		return state === "done" && !all ? sorted.slice(0, FEW) : sorted;
	};
	return (
		<>
			{run === undefined ? null : conversation === null ? (
				<FirstWords run={run} workspace={workspace} />
			) : (
				<Talk key={conversation} session={conversation} />
			)}
			<ErrorLine text={action.error} />
			{groups.map((group) => {
				const { state, pieces } = group;
				if (pieces.length === 0) return null;
				const every =
					run === undefined || pieces.length < 2
						? undefined
						: state === "proposed"
							? {
									words: t("startAll", pieces.length),
									press: () => action.run((ctx) => run.start({ task: null }, ctx)),
								}
							: state === "working"
								? { words: t("stopAll"), press: () => action.run((ctx) => run.stop({ task: null }, ctx)) }
								: undefined;
				return (
					<section className={styles.group} data-tung-group={state} key={state}>
						<div className={styles.groupHead}>
							<h2 className={styles.heading}>{t(state)}</h2>
							{every === undefined ? null : (
								<Button
									data-tung-group-act={state}
									density="compact"
									hierarchy={state === "proposed" ? "primary" : "tertiary"}
									onClick={() => void every.press()}
									pending={action.pending}
								>
									{every.words}
								</Button>
							)}
						</div>
						<Pieces all={tasks} pieces={shown(group)} run={run} />
						{state === "done" && !all && pieces.length > FEW ? (
							<Button hierarchy="tertiary" onClick={() => setAll(true)}>
								{t("more")}
							</Button>
						) : null}
					</section>
				);
			})}
			{run === undefined ? null : (
				<IconButton
					aria-label={t("settings")}
					className={styles.settings}
					data-tung-home-settings=""
					hierarchy="tertiary"
					onClick={() => sheet.open("work-settings")}
				>
					<SettingsIcon />
				</IconButton>
			)}
			{run !== undefined && sheet.isOpen("work-settings") ? (
				<SettingsSheet onClose={() => sheet.close()} run={run} settings={settings} />
			) : null}
		</>
	);
}

/** The box before anything was said: the first words make the conversation. */
function FirstWords({ workspace, run }: { readonly workspace: WorkspaceId; readonly run: Run }) {
	const links = useLinks();
	const where = useMemo(() => ({ workspace }), [workspace]);
	return (
		<Composer
			draft={`tung.tasks/${workspace}`}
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

/** The conversation's box: what was said there last opens it, and what is sent goes there and opens it. */
function Box({ session, conversation }: { readonly session: WorkspaceId; readonly conversation: ConversationKey }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const feed = useHeld(AgentConversation, { session: sessionOf(session), conversation }, VIEW);
	const view = feed.kind === "ready" ? feed.held.data.view : null;
	const said = useMemo(() => lastSaid(view), [view]);
	const send = feed.kind === "ready" ? feed.held.can.send : undefined;
	const where = useMemo(
		() => ({ workspace: session, session: sessionOf(session), conversation }),
		[session, conversation],
	);
	const href = links.href({ kind: "workspace", workspace: session });
	const header = useMemo(
		() => (
			<a aria-label={t("openConversation")} className={styles.last} data-tung-conversation="" href={href}>
				<span>{said === "" ? t("thinking") : said}</span>
				<span aria-hidden>›</span>
			</a>
		),
		[said, href, t],
	);
	return (
		<div className={styles.box}>
			<Composer
				draft={`${session}/${conversation}`}
				header={header}
				send={async (parts, { whenBusy }, context) => {
					if (send === undefined) throw new Error(t("thinking"));
					await send.submit({ parts: [...parts], whenBusy, requestId: uuidv7() }, context);
					links.open({ kind: "workspace", workspace: session });
				}}
				slots={SLOTS}
				where={where}
			/>
		</div>
	);
}
