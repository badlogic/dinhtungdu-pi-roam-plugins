// The one mark in a session's message box: how the checks stand for the files as they are now. A sign alone while there
// is nothing to do, with its word when they failed. Nothing while the project names no commands. A press opens the pane.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { plugin, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import styles from "./checks.module.css";
import { SessionChecks } from "./contract.ts";
import { messages } from "./messages.ts";
import { Sign } from "./standing.tsx";

export const ChecksPane = plugin("tung.checks").sidePart<undefined>("pane");

export function ChecksMark({ where }: ComposerButtonProps) {
	return where.session === undefined ? null : <Mark key={where.session} session={where.session} />;
}

const NOW = ["now"] as const;

function Mark({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(SessionChecks, { session }, NOW);
	const side = useSessionSide();
	if (hold.kind !== "ready" || side === undefined) return null;
	const { standing, looked, goal } = hold.held.data.now;
	if (standing === "none" || !looked) return null;
	// While Pi is at it a failure is its business, not the person's.
	const going = goal?.over === "" ? goal : undefined;
	const word = going !== undefined ? t("tryNow", going.round) : standing === "failed" ? t("failed") : undefined;
	const said = going === undefined ? t("mark", t(standing)) : t("markGoing", going.round, going.rounds);
	return (
		<Button
			aria-label={said}
			className={styles.mark}
			data-tung-checks={standing}
			density="compact"
			hierarchy="tertiary"
			onClick={() => side.open(ChecksPane)}
			title={said}
		>
			<Sign of={going === undefined ? standing : "running"} />
			{word === undefined ? null : (
				<span className={styles.word} data-failed={going === undefined ? "" : undefined}>
					{word}
				</span>
			)}
		</Button>
	);
}
