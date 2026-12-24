// A topic's skills in teaching order: each with its level against the target and its next review.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Skill, Topic } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./tutor.module.css";

export function SkillList({ topic }: { readonly topic: Topic }) {
	return (
		<ul className={styles.list}>
			{topic.skills.map((skill) => (
				<SkillRow key={skill.name} skill={skill} target={topic.target} />
			))}
		</ul>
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
