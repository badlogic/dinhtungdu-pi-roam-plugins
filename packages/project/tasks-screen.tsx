// A project's tasks: what needs a person first, then what is being worked on, what waits and what is done.
import { Button, Heading, Input, Text, TextArea } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ErrorLine,
	type Held,
	RowList,
	SheetFrame,
	SwitchRow,
	type ThingViewProps,
	useAction,
	useLinks,
	useMessages,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useState } from "react";
import { AT_ONCE_MAX, type Settings, type Task, type TaskState, type TasksKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { TaskSheet } from "./task-sheet.tsx";
import styles from "./tasks.module.css";

export const TASKS_READ = ["name", "tasks", "settings"] as const;

/** What Run gives on a list. */
export type Run = NonNullable<Held<typeof TasksKind.contract, readonly []>["can"]["run"]>;

/** The groups, what a person has to do something about first. */
const GROUPS: readonly TaskState[] = ["needs", "review", "working", "waiting", "done"];

export function TasksScreen({ held }: ThingViewProps<typeof TasksKind, typeof TASKS_READ>) {
	const { t } = useMessages(messages);
	const { name, tasks, settings } = held.data;
	const { run } = held.can;
	const sheet = useSheet();
	const action = useAction(run);
	const opened = tasks.find((task) => sheet.isOpen(`task-${task.id}`));
	return (
		<div className={styles.page} data-tung-tasks="">
			<header className={styles.head}>
				<div className={styles.title}>
					<Heading level={1} size={3}>
						{name}
					</Heading>
					{settings.running || tasks.length === 0 ? null : <span className={styles.quiet}>{t("pausedHint")}</span>}
				</div>
				{run === undefined ? null : (
					<div className={styles.acts}>
						<Button
							data-tung-tasks-run={settings.running ? "on" : "off"}
							hierarchy={!settings.running && tasks.length > 0 ? "primary" : "secondary"}
							onClick={() => void action.run((ctx) => run.set({ running: !settings.running }, ctx))}
							pending={action.pending}
						>
							{t(settings.running ? "pause" : "start")}
						</Button>
						<Button
							data-tung-tasks-add=""
							hierarchy="secondary"
							iconStart={<AddIcon />}
							onClick={() => sheet.open("add")}
						>
							{t("add")}
						</Button>
						{tasks.length === 0 ? null : (
							<Button data-tung-tasks-plan-open="" hierarchy="secondary" onClick={() => sheet.open("plan")}>
								{t("plan")}
							</Button>
						)}
						<Button hierarchy="tertiary" onClick={() => sheet.open("settings")}>
							{t("settings")}
						</Button>
					</div>
				)}
			</header>
			<ErrorLine text={action.error} />
			{tasks.length > 0 ? null : (
				<>
					{run === undefined ? null : (
						<section className={styles.plan}>
							<Heading level={2} size={5}>
								{t("plan")}
							</Heading>
							<Plan run={run} />
						</section>
					)}
					<Text className={styles.quiet}>{t("empty")}</Text>
				</>
			)}
			<div className={styles.groups}>
				{GROUPS.map((state) => (
					<Group
						all={tasks}
						key={state}
						onOpen={(id) => sheet.open(`task-${id}`)}
						state={state}
						tasks={tasks.filter((task) => task.state === state)}
					/>
				))}
			</div>
			{run !== undefined && sheet.isOpen("add") ? (
				<SheetFrame onClose={() => sheet.close()} title={t("addTitle")}>
					<AddForm close={() => sheet.close()} run={run} />
				</SheetFrame>
			) : null}
			{run !== undefined && sheet.isOpen("plan") ? (
				<SheetFrame onClose={() => sheet.close()} title={t("plan")}>
					<Plan run={run} />
				</SheetFrame>
			) : null}
			{run !== undefined && sheet.isOpen("settings") ? (
				<SheetFrame onClose={() => sheet.close()} title={t("settings")}>
					<SettingsForm run={run} settings={settings} />
				</SheetFrame>
			) : null}
			{opened === undefined ? null : (
				<SheetFrame onClose={() => sheet.close()} title={opened.title}>
					<TaskSheet close={() => sheet.close()} run={run} task={opened} />
				</SheetFrame>
			)}
		</div>
	);
}

function Group({
	state,
	tasks,
	all,
	onOpen,
}: {
	readonly state: TaskState;
	readonly tasks: readonly Task[];
	readonly all: readonly Task[];
	readonly onOpen: (id: number) => void;
}) {
	const { t } = useMessages(messages);
	if (tasks.length === 0) return null;
	// Newest first where something happened; in the list's order where it is still to come.
	const shown = state === "waiting" ? tasks : [...tasks].sort((a, b) => b.at - a.at);
	return (
		<section className={styles.group} data-tung-tasks-group={state}>
			<Heading level={2} size={6}>
				{t(state)} <span className={styles.quiet}>{tasks.length}</span>
			</Heading>
			<ul className={styles.list}>
				{shown.map((task) => {
					const before = all.filter(({ id, state }) => task.after.includes(id) && state !== "done");
					const line =
						state === "waiting" && before.length > 0
							? t("waitsFor", before.map(({ title }) => title).join(", "))
							: task.note;
					return (
						<li key={task.id}>
							<button
								className={styles.task}
								data-state={state}
								data-tung-task={task.id}
								onClick={() => onOpen(task.id)}
								type="button"
							>
								<span className={styles.name}>{task.title}</span>
								{state === "waiting" ? null : (
									<span className={styles.when}>
										<TimeAgo at={task.at as never} />
									</span>
								)}
								{line === "" ? null : <span className={styles.note}>{line}</span>}
							</button>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

/** A wish, planned with the person in a session of its own. */
function Plan({ run }: { readonly run: Run }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(run);
	const [wish, setWish] = useState("");
	const plan = async () => {
		const done = await action.run((ctx) => run.plan({ wish: wish.trim() }, ctx));
		if (done.kind === "done") links.open({ kind: "workspace", workspace: done.value as WorkspaceId });
	};
	return (
		<div className={styles.form}>
			<Text className={styles.quiet}>{t("planHint")}</Text>
			<TextArea
				aria-label={t("planPlaceholder")}
				data-tung-tasks-wish=""
				maxLength={20_000}
				onChange={(event) => setWish(event.currentTarget.value)}
				placeholder={t("planPlaceholder")}
				rows={3}
				value={wish}
			/>
			<ErrorLine text={action.error} />
			<div>
				<Button
					data-tung-tasks-plan=""
					disabled={wish.trim() === ""}
					hierarchy="primary"
					onClick={plan}
					pending={action.pending}
				>
					{t("planGo")}
				</Button>
			</div>
		</div>
	);
}

function AddForm({ run, close }: { readonly run: Run; readonly close: () => void }) {
	const { t } = useMessages(messages);
	const action = useAction(run);
	const [title, setTitle] = useState("");
	const [brief, setBrief] = useState("");
	const save = async () => {
		const task = { title: title.trim(), brief: brief.trim() === "" ? title.trim() : brief.trim() };
		if ((await action.run((ctx) => run.add({ tasks: [task] }, ctx))).kind === "done") close();
	};
	return (
		<div className={styles.form}>
			<Input
				aria-label={t("title")}
				autoFocus
				data-tung-tasks-title=""
				maxLength={200}
				onChange={(event) => setTitle(event.currentTarget.value)}
				placeholder={t("title")}
				value={title}
			/>
			<TextArea
				aria-label={t("brief")}
				maxLength={20_000}
				onChange={(event) => setBrief(event.currentTarget.value)}
				placeholder={t("brief")}
				rows={6}
				value={brief}
			/>
			<ErrorLine text={action.error} />
			<Button
				data-tung-tasks-save=""
				disabled={title.trim() === ""}
				hierarchy="primary"
				onClick={save}
				pending={action.pending}
			>
				{t("save")}
			</Button>
		</div>
	);
}

function SettingsForm({ run, settings }: { readonly run: Run; readonly settings: Settings }) {
	const { t } = useMessages(messages);
	const action = useAction(run);
	const set = (atOnce: number) => void action.run((ctx) => run.set({ atOnce }, ctx));
	return (
		<div className={styles.form}>
			<div className={styles.count}>
				<div className={styles.title}>
					<span>{t("atOnce")}</span>
					<span className={styles.quiet}>{t("atOnceHint")}</span>
				</div>
				<div className={styles.acts}>
					<Button
						aria-label={`${t("atOnce")} −`}
						disabled={settings.atOnce <= 1 || action.pending}
						hierarchy="secondary"
						onClick={() => set(settings.atOnce - 1)}
					>
						−
					</Button>
					<span data-tung-tasks-at-once="">{settings.atOnce}</span>
					<Button
						aria-label={`${t("atOnce")} +`}
						disabled={settings.atOnce >= AT_ONCE_MAX || action.pending}
						hierarchy="secondary"
						onClick={() => set(settings.atOnce + 1)}
					>
						+
					</Button>
				</div>
			</div>
			<RowList>
				<SwitchRow
					checked={settings.lands}
					description={t("landsHint")}
					label={t("lands")}
					onChange={(lands) => void action.run((ctx) => run.set({ lands }, ctx))}
				/>
			</RowList>
			<ErrorLine text={action.error} />
		</div>
	);
}
