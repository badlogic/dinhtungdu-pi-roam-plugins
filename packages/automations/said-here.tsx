// A run's message in its session: the prompt, and under it which run it is, without what only the agent is told.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import styles from "./automations.module.css";
import type { Said } from "./contract.ts";
import { messages } from "./messages.ts";
import { useMoments } from "./moments.ts";

export function RunSaid({ entry }: EntryRendererProps<Said>) {
	const { t } = useMessages(messages);
	const moments = useMoments();
	const { prompt, due, late } = entry.data;
	const at = due === null ? "" : moments.at(Intl.DateTimeFormat().resolvedOptions().timeZone, due);
	return (
		<div className={styles.message} data-automation-said={late ? "late" : ""}>
			<p className={styles.prompt}>{prompt}</p>
			<span className={styles.quiet}>{due === null ? t("saidNow") : t(late ? "saidLate" : "saidDue", at)}</span>
		</div>
	);
}
