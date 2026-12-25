// The one mark in a session's message box: how the checks stand for the files as they are now. Nothing while the
// project names no commands. A press opens the pane.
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
	const { standing, looked } = hold.held.data.now;
	if (standing === "none" || !looked) return null;
	return (
		<Button
			aria-label={t("mark", t(standing))}
			className={styles.mark}
			data-tung-checks={standing}
			density="compact"
			hierarchy="tertiary"
			onClick={() => side.open(ChecksPane)}
			title={t("mark", t(standing))}
		>
			<Sign of={standing} />
			<span className={styles.word}>{t(standing)}</span>
		</Button>
	);
}
