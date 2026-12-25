// A session's face in a list. Studio draws each session as a creature of its own, the same one everywhere; without it,
// Pi's marks say how it is.
import { CheckIcon, plugin, useComponent } from "@earendil-works/pi-roam/v1/web";
import { SessionMark } from "@earendil-works/pi-roam/v1/web/sessions";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import type { TaskState } from "./contract.ts";
import styles from "./work.module.css";

export type Mood = "asleep" | "working" | "wants" | "failed";

/** What Studio offers, by its name there (`tung.studio`, `session-face.ts`): a copy, as nothing of it is needed here. */
const SessionFace = plugin("tung.studio").component<{
	readonly session: string | null;
	readonly mood: Mood;
	readonly size?: number;
}>("session-face");

/** `session: null`: work that has none yet. */
export function Face({
	session,
	mood,
	done = false,
	size = 24,
}: {
	readonly session: string | null;
	readonly mood: Mood;
	readonly done?: boolean;
	readonly size?: number;
}) {
	const Drawn = useComponent(SessionFace);
	if (Drawn !== undefined) return <Drawn mood={mood} session={session} size={size} />;
	return (
		<span className={styles.mark} data-size={size}>
			{done ? (
				<CheckIcon />
			) : mood === "working" ? (
				<WorkingMark working />
			) : mood === "asleep" ? (
				<span className={styles.ring} />
			) : (
				<SessionMark status={mood === "wants" ? "unread" : "failed"} />
			)}
		</span>
	);
}

export const moodOf = (state: TaskState): Mood =>
	state === "working" ? "working" : state === "needs" || state === "review" ? "wants" : "asleep";
