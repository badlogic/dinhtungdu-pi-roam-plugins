// The one mark in a session's message box: how all of it, points and commands, stands for the files as they are now. A sign
// alone while there is nothing to do, with its word when something failed. Nothing while there are neither. A press opens
// the pane.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { plugin, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import styles from "./checks.module.css";
import { SessionChecks } from "./contract.ts";
import { messages } from "./messages.ts";
import { useRest } from "./proof.tsx";
import { Sign } from "./standing.tsx";

export const ChecksPane = plugin("tung.checks").sidePart<undefined>("pane");

export function ChecksMark({ where }: ComposerButtonProps) {
	return where.session === undefined ? null : <Mark key={where.session} session={where.session} />;
}

const NOW = ["now"] as const;

function Mark({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const rest = useRest();
	const hold = useHeld(SessionChecks, { session }, NOW);
	const side = useSessionSide();
	if (hold.kind !== "ready") return null;
	const { standing, whole, tally, looked, goal, trying } = hold.held.data.now;
	// Read first: on a project's home, which has no views beside it, Pi would else say that it is read for nothing.
	if (whole === "none" || !looked || side === undefined) return null;
	// While Pi is at it a failure is its business, not the person's.
	const going = goal?.over === "" ? goal : undefined;
	const word = going !== undefined ? t("tryNow", going.round) : whole === "failed" ? t("failed") : undefined;
	const parts = [
		tally.all === 0 ? "" : t("head", tally.proven, tally.all),
		rest(tally),
		standing === "none" ? "" : t("markCommands", t(standing).toLowerCase()),
	].filter((part) => part !== "");
	const said =
		going !== undefined
			? t("markGoing", going.round, going.rounds)
			: t(trying?.waits === false ? "markTrying" : "mark", parts.join(", "));
	return (
		<Button
			aria-label={said}
			className={styles.mark}
			data-tung-checks={whole}
			density="compact"
			hierarchy="tertiary"
			onClick={() => side.open(ChecksPane)}
			title={said}
		>
			<Sign of={going === undefined ? whole : "running"} />
			{word === undefined ? null : (
				<span className={styles.word} data-failed={going === undefined ? "" : undefined}>
					{word}
				</span>
			)}
		</Button>
	);
}
