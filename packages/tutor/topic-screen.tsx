// A topic: its ring, Begin or Continue, each skill with its level and next review, and the latest graded answers.
import { Heading, Text } from "@earendil-works/elanor-react";
import { type ThingViewProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Answer, Skill, TopicKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { Ring } from "./ring.tsx";
import { stageOf } from "./rules.ts";
import { StudyButton } from "./study-button.tsx";
import styles from "./tutor.module.css";

export const TOPIC_READ = ["name", "topic", "log"] as const;

/** How many answers the page shows. */
const SHOWN = 20;

export function TopicScreen({ held }: ThingViewProps<typeof TopicKind, typeof TOPIC_READ>) {
	const { t } = useMessages(messages);
	const { name, topic, log } = held.data;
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
					{learn !== undefined && <StudyButton fresh={stage === "new"} learn={learn} />}
				</div>
			</div>
			{topic.skills.length === 0 ? (
				<Text>{t("noSkills")}</Text>
			) : (
				<ul className={styles.list}>
					{topic.skills.map((skill) => (
						<SkillRow key={skill.name} skill={skill} target={topic.target} />
					))}
				</ul>
			)}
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

function SkillRow({ skill, target }: { readonly skill: Skill; readonly target: number }) {
	const { t } = useMessages(messages);
	const review =
		skill.dueAt === null
			? undefined
			: skill.dueAt <= Date.now()
				? t("dueNow")
				: t("dueOn", new Date(skill.dueAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
	return (
		<li className={styles.skill} data-tutor-skill={skill.name}>
			<span>{skill.name}</span>
			<span className={styles.quiet}>{review}</span>
			<span aria-label={t("level", skill.level, target)} className={styles.level} role="img">
				{[1, 2, 3, 4, 5].map((level) => (
					<span
						key={level}
						className={level <= skill.level ? styles.on : styles.off}
						data-target={level === target}
					/>
				))}
			</span>
		</li>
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
