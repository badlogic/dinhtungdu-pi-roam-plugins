// A tutor workspace's topics, a row each, and the sheet that adds one.
import { Button, Heading, Input, Text, TextArea } from "@earendil-works/elanor-react";
import { compareNames, mayMake, type ThingListRow, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ErrorLine,
	RowList,
	SheetFrame,
	SwitchRow,
	useAction,
	useLinks,
	useMakeIn,
	useMessages,
	useSheet,
	useThing,
	useThings,
	useWorkspace,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useRef, useState } from "react";
import { type TopicId, TopicKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { Ring } from "./ring.tsx";
import { dueSkills, progressOf, stageOf } from "./rules.ts";
import { StudyButton } from "./study-button.tsx";
import styles from "./tutor.module.css";

const MAKES = ["makes"] as const;
const TOPIC = ["topic"] as const;

export function TopicsScreen({ workspace }: Pick<WorkspaceViewProps, "workspace">) {
	const { t } = useMessages(messages);
	const topics = useThings(workspace, { kind: TopicKind });
	const place = useWorkspace(workspace, MAKES);
	const rows = useMemo(() => (topics.kind === "ready" ? [...topics.rows].sort(compareNames) : []), [topics]);
	return (
		<div className={styles.page}>
			<header className={styles.head}>
				<Heading level={1} size={2}>
					{t("app")}
				</Heading>
				{place.kind === "ready" && mayMake(place.held.data.makes, TopicKind) && <NewTopic workspace={workspace} />}
			</header>
			{topics.kind === "loading" ? (
				<Text>{t("loading")}</Text>
			) : topics.kind === "failed" ? (
				<ErrorLine text={topics.error} />
			) : topics.kind === "unavailable" ? (
				<Text>{t("unavailable")}</Text>
			) : rows.length === 0 ? (
				<Text>{t("noTopics")}</Text>
			) : (
				<ul className={styles.rows}>
					{rows.map((row) => (
						<TopicRow key={row.thing} row={row} workspace={workspace} />
					))}
				</ul>
			)}
		</div>
	);
}

/** One topic: the row opens its page, the button at its end goes straight on with it. */
function TopicRow({ row, workspace }: { readonly row: ThingListRow; readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	// The list asked for topics only.
	const hold = useThing(TopicKind, workspace, row.thing as TopicId, TOPIC);
	const href = links.href({ kind: "thing", workspace, thing: row.thing });
	if (hold.kind === "failed")
		return (
			<li>
				<ErrorLine text={hold.error} />
			</li>
		);
	if (hold.kind !== "ready") return <li className={styles.row}>{row.name}</li>;
	const { topic } = hold.held.data;
	const { learn } = hold.held.can;
	const due = dueSkills(topic, Date.now()).length;
	const stage = stageOf(topic);
	return (
		<li className={styles.row} data-tutor-topic={row.thing}>
			<Ring small topic={topic} />
			<div className={styles.words}>
				<a className={styles.name} href={href}>
					{row.name}
				</a>
				<span className={styles.quiet}>
					{t(`stage_${stage}`)}
					{topic.skills.length > 0 && ` · ${progressOf(topic)}%`}
					{due > 0 ? ` · ${t("due", due)}` : topic.skills.length > 0 && ` · ${t("skills", topic.skills.length)}`}
				</span>
			</div>
			{learn !== undefined && (
				<div className={styles.act}>
					<StudyButton
						fresh={stage === "new"}
						learn={learn}
						quiet
						topic={row.thing as TopicId}
						workspace={workspace}
					/>
				</div>
			)}
		</li>
	);
}

function NewTopic({ workspace }: { readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	return (
		<>
			<Button hierarchy="primary" onClick={() => sheet.open("new-topic")}>
				<AddIcon />
				{t("newTopic")}
			</Button>
			{sheet.isOpen("new-topic") && (
				<SheetFrame onClose={() => sheet.close()} title={t("newTopic")}>
					<NewTopicForm close={sheet.close} workspace={workspace} />
				</SheetFrame>
			)}
		</>
	);
}

/** The sheet's form, one per opening. The topic opens on its own page, where Begin starts the first session. */
function NewTopicForm({ workspace, close }: { readonly workspace: WorkspaceId; readonly close: () => void }) {
	const { t } = useMessages(messages);
	const makeIn = useMakeIn();
	const links = useLinks();
	const action = useAction();
	const [name, setName] = useState("");
	const [goal, setGoal] = useState("");
	const [full, setFull] = useState(false);
	// A make that answers after the sheet closed still counts, but moves nothing.
	const shown = useRef(false);
	useEffect(() => {
		shown.current = true;
		return () => {
			shown.current = false;
		};
	}, []);
	const make = async () => {
		const made = await action.run((ctx) =>
			makeIn(workspace, TopicKind, { name: name.trim(), input: { goal: goal.trim(), full } }, ctx),
		);
		if (made.kind !== "done" || !shown.current) return;
		links.open({ kind: "thing", workspace, thing: made.value.thing });
		close();
	};
	return (
		<div className={styles.form}>
			<Input
				aria-label={t("name")}
				autoFocus
				disabled={action.pending}
				maxLength={200}
				onChange={(event) => setName(event.currentTarget.value)}
				placeholder={t("name")}
				value={name}
			/>
			<TextArea
				aria-label={t("goal")}
				disabled={action.pending}
				maxLength={2_000}
				onChange={(event) => setGoal(event.currentTarget.value)}
				placeholder={t("goal")}
				rows={3}
				value={goal}
			/>
			<RowList>
				<SwitchRow checked={full} label={t("full")} onChange={setFull} />
			</RowList>
			<Button
				data-studio-ends=""
				disabled={name.trim() === ""}
				hierarchy="primary"
				onClick={make}
				pending={action.pending}
			>
				{t("start")}
			</Button>
			<ErrorLine text={action.error} />
		</div>
	);
}
