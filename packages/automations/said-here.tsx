// A run in its session. What runs by itself is quiet there: one line with the automation's name and the time, which a
// press unfolds to what it was told; and one where a quiet run ended with nothing new.
import { drawnInput } from "@earendil-works/pi-roam/v1/harness";
import { ExpandMoreIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps, Label, ToolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { useId, useState } from "react";
import styles from "./automations.module.css";
import type { Said } from "./contract.ts";
import { ClockIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { ownZone, useMoments } from "./moments.ts";

export function RunSaid({ entry, committed }: EntryRendererProps<Said>) {
	const { t } = useMessages(messages);
	const moments = useMoments();
	const [open, setOpen] = useState(false);
	const id = useId();
	const { prompt, due, late } = entry.data;
	const sent = committed?.model?.[0]?.timestamp;
	const was = due === null ? t("saidNow") : late ? t("saidLate", moments.at(ownZone(), due)) : null;
	return (
		<div className={styles.run} data-automation-said={late ? "late" : ""}>
			<button
				aria-controls={open ? id : undefined}
				aria-expanded={open}
				className={styles.runLine}
				data-automation-unfold=""
				onClick={() => setOpen(!open)}
				type="button"
			>
				<ClockIcon />
				<span className={styles.runName}>{nameOf(entry.data, committed) ?? t("automation")}</span>
				<span className={styles.runTime}>
					{" · "}
					{sent === undefined ? t("saidWaits") : moments.brief(sent)}
					{late ? ` · ${t("late")}` : ""}
				</span>
				<ExpandMoreIcon />
			</button>
			{open ? (
				<div className={styles.runTold} id={id}>
					{was === null ? null : <p className={styles.quiet}>{was}</p>}
					<p className={styles.prompt}>{prompt}</p>
				</div>
			) : null}
		</div>
	);
}

/** Runs of before their name was kept with them have it as who sent them. */
function nameOf({ name }: Said, committed: EntryRendererProps<Said>["committed"]): string | undefined {
	if (name !== undefined) return name;
	const author = drawnInput(committed)?.author;
	return author?.kind === "plugin" ? author.name : undefined;
}

const NOTHING: Label = { kind: "tool", verb: messages.message("nothingNew") };

/** The end of a quiet run, in place of an answer. */
export const nothingNewCard: ToolCard = {
	describe: () => NOTHING,
	summary: (count) => ({ message: messages.message("nothingNew"), count }),
	standalone: true,
	item: NothingNew,
};

function NothingNew() {
	const { t } = useMessages(messages);
	return (
		<p className={styles.nothing} data-automation-nothing="">
			{t("nothingNew")}
		</p>
	);
}
