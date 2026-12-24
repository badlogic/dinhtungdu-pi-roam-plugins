// A topic: its ring, Begin or Continue, each skill with its level and next review, and the latest graded answers.
import { Heading, Text } from "@earendil-works/elanor-react";
import { type ThingViewProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Answer, TopicKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { Ring } from "./ring.tsx";
import { stageOf } from "./rules.ts";
import { SkillList } from "./skill-list.tsx";
import { KeepButton, StudyButton } from "./study-button.tsx";
import styles from "./tutor.module.css";

export const TOPIC_READ = ["name", "topic", "log", "noteName"] as const;

/** How many answers the page shows. */
const SHOWN = 20;

export function TopicScreen({ held, thing, workspace }: ThingViewProps<typeof TopicKind, typeof TOPIC_READ>) {
	const { t } = useMessages(messages);
	const { name, topic, log, noteName } = held.data;
	const { learn } = held.can;
	const stage = stageOf(topic);
	const latest = log.slice(-SHOWN).reverse();
	return (
		<div className={styles.page}>
			<div className={styles.top}>
				<Ring topic={topic} />
				<div className={styles.about}>
					<Heading level={1} size={4}>
						{name}
					</Heading>
					<span className={styles.quiet}>{t(`stage_${stage}`)}</span>
					{topic.goal !== "" && <Text>{topic.goal}</Text>}
					{learn !== undefined && (
						<StudyButton fresh={stage === "new"} learn={learn} topic={thing} workspace={workspace} />
					)}
					{noteName !== "" ? (
						<span className={styles.quiet}>{t("kept", noteName)}</span>
					) : (
						learn !== undefined && <KeepButton learn={learn} topic={thing} workspace={workspace} />
					)}
				</div>
			</div>
			{topic.skills.length === 0 ? <Text>{t("noSkills")}</Text> : <SkillList topic={topic} />}
			{topic.notes !== "" && (
				<section className={styles.section}>
					<Heading level={2} size={5}>
						{t("notes")}
					</Heading>
					<p className={styles.said}>{topic.notes}</p>
				</section>
			)}
			<section className={styles.section}>
				<Heading level={2} size={5}>
					{t("answers")}
				</Heading>
				{latest.length === 0 ? (
					<Text>{t("noAnswers")}</Text>
				) : (
					<ul className={styles.list}>
						{latest.map((answer) => (
							<AnswerRow key={`${answer.at}/${answer.skill}`} answer={answer} />
						))}
					</ul>
				)}
			</section>
		</div>
	);
}

/** One graded answer, folded to its question. */
function AnswerRow({ answer }: { readonly answer: Answer }) {
	const { t } = useMessages(messages);
	return (
		<li>
			<details className={styles.answer}>
				<summary>
					<span className={styles.quiet}>
						{t(`grade_${answer.grade}`)} · {answer.skill}
						{answer.from !== answer.to && ` · ${t("moved", answer.from, answer.to)}`}
					</span>
					<span className={styles.question}>{answer.question}</span>
				</summary>
				<p className={styles.said}>{answer.answer}</p>
				<p className={`${styles.said} ${styles.quiet}`}>{answer.why}</p>
			</details>
		</li>
	);
}
