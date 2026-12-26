// One quiet line on the learner's note. It is kept in the background, so there is nothing to press unless that failed.
import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, type Held, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { NoteState, TopicKind } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./tutor.module.css";

export function NoteLine({
	learn,
	name,
	state,
}: {
	readonly learn: Held<typeof TopicKind.contract, readonly []>["can"]["learn"];
	readonly name: string;
	readonly state: NoteState;
}) {
	const { t } = useMessages(messages);
	const action = useAction(learn);
	if (state === "none") return null;
	return (
		<span className={styles.quiet} data-tutor-note={state}>
			{state === "failed"
				? t("noteFailed")
				: state === "writing"
					? t("noteWriting")
					: name === ""
						? t("noteDue")
						: t("kept", name)}
			{state === "failed" && learn !== undefined && (
				<Button
					className={styles.again}
					hierarchy="tertiary"
					onClick={() => action.run((ctx) => learn.keep({}, ctx))}
					pending={action.pending}
				>
					{t("tryAgain")}
				</Button>
			)}
			<ErrorLine text={action.error} />
		</span>
	);
}
