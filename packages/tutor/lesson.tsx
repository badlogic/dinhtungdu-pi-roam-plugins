// A lesson: the study session's chat (Pi's own session view) with the topic's skill map beside it, or behind a button
// on a phone.
import { Button, Text } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionView } from "@earendil-works/pi-roam/v1/transcript";
import {
	ErrorLine,
	HostedView,
	type OnPiece,
	SheetFrame,
	useMessages,
	useNarrowViewport,
	useSheet,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type StudyStart, type Topic, type TopicId, TopicKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { Ring } from "./ring.tsx";
import { SkillList } from "./skill-list.tsx";
import styles from "./tutor.module.css";
import { TutorBar } from "./tutor-bar.tsx";

const TOPIC = ["name", "topic"] as const;

/** Session `session`'s chat, filling its place. */
export function LessonChat({
	session,
	piece,
	onPiece,
}: {
	readonly session: WorkspaceId;
	readonly piece: readonly string[];
	readonly onPiece: OnPiece;
}) {
	return (
		<div className={styles.chat} data-tutor-lesson={session}>
			<HostedView
				onPiece={onPiece}
				piece={piece}
				target={{ kind: "workspace", workspace: session }}
				view={SessionView}
			/>
		</div>
	);
}

export function Lesson({
	workspace,
	thing,
	session,
	piece,
	onPiece,
}: {
	readonly workspace: WorkspaceId;
	readonly thing: TopicId;
	readonly session: WorkspaceId;
	readonly piece: readonly string[];
	readonly onPiece: OnPiece;
}) {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const sheet = useSheet();
	const hold = useThing(TopicKind, workspace, thing, TOPIC);
	const held = hold.kind === "ready" ? hold.held.data : undefined;
	return (
		<div className={styles.app}>
			<TutorBar title={held?.name} to={{ kind: "thing", workspace, thing }}>
				{narrow && held !== undefined && (
					<Button hierarchy="secondary" onClick={() => sheet.open("skills")}>
						{t("showSkills")}
					</Button>
				)}
			</TutorBar>
			{hold.kind === "failed" && <ErrorLine text={hold.error} />}
			<div className={styles.lesson}>
				<LessonChat onPiece={onPiece} piece={piece} session={session} />
				{!narrow && held !== undefined && (
					<aside aria-label={t("showSkills")} className={styles.map}>
						<SkillMap topic={held.topic} />
					</aside>
				)}
			</div>
			{narrow && held !== undefined && sheet.isOpen("skills") && (
				<SheetFrame onClose={() => sheet.close()} title={t("showSkills")}>
					<div className={styles.map}>
						<SkillMap topic={held.topic} />
					</div>
				</SheetFrame>
			)}
		</div>
	);
}

function SkillMap({ topic }: { readonly topic: Topic }) {
	const { t } = useMessages(messages);
	return (
		<>
			<Ring topic={topic} />
			{topic.skills.length === 0 ? <Text>{t("noSkills")}</Text> : <SkillList topic={topic} />}
		</>
	);
}

/** The learner's first message, in the transcript's bubble. */
export function StudyStarted({ entry }: EntryRendererProps<StudyStart>) {
	const { t } = useMessages(messages);
	return <p className={styles.started}>{t("letsStudy", entry.data.name)}</p>;
}
