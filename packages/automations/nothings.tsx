// The runs of a quiet automation that brought nothing new. Its chat doesn't show them; here is when each was, and a press
// opens the chat at it, where it is shown for that visit.
import { sessionOf } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ExpandMoreIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { TranscriptEntryLink, type TranscriptEntryLinkProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useId, useState } from "react";
import styles from "./automations.module.css";
import type { Nothing } from "./contract.ts";
import { messages } from "./messages.ts";
import { ownZone, useMoments } from "./moments.ts";
import line from "./quiet-line.module.css";

export function Nothings({ runs }: { readonly runs: readonly Nothing[] }) {
	const { t } = useMessages(messages);
	const moments = useMoments();
	const [open, setOpen] = useState(false);
	const id = useId();
	const [newest] = runs;
	if (newest === undefined) return null;
	return (
		<div className={styles.nothings} data-automation-nothings={runs.length}>
			<button
				aria-controls={open ? id : undefined}
				aria-expanded={open}
				className={line.press}
				data-automation-nothings-unfold=""
				onClick={() => setOpen(!open)}
				type="button"
			>
				{t("nothings", moments.at(ownZone(), newest.at))}
				<ExpandMoreIcon />
			</button>
			{open ? (
				<ul id={id}>
					{runs.map(({ at, session, conversation, entry }) => (
						<li key={at}>
							{/* As the worker gave them, which has them from Pi. */}
							<TranscriptEntryLink
								conversation={conversation as ConversationKey}
								entry={entry as TranscriptEntryLinkProps["entry"]}
								session={sessionOf(session)}
							>
								{(href) => (
									<a data-automation-nothing={entry} href={href}>
										{moments.at(ownZone(), at)}
									</a>
								)}
							</TranscriptEntryLink>
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}
