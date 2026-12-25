// What "+ New, Model provider" shows for it: nothing to fill in, only whether Claude Code is ready.
import type { InputOf } from "@earendil-works/pi-roam/v1";
import { type MakeProps, RowNote, useHeld, useMakeState, useMessages } from "@earendil-works/pi-roam/v1/web";
import styles from "./claude.module.css";
import { ClaudeHere, type ClaudeProvider } from "./contract.ts";
import { messages } from "./messages.ts";
import { SignIn, Standing } from "./signed-in.tsx";

const HERE = {};
const READ = ["claude"] as const;

export function MakeClaude({ onState }: MakeProps<InputOf<typeof ClaudeProvider>>) {
	const { t } = useMessages(messages);
	const hold = useHeld(ClaudeHere, HERE, READ);
	const claude = hold.kind === "ready" ? hold.held.data.claude : undefined;
	const refused = hold.kind === "unavailable";
	const ready = claude?.kind === "signedIn";
	useMakeState(
		onState,
		() => (ready ? { kind: "ready", input: {} } : { kind: "missing", line: t(refused ? "ownersOnly" : "first") }),
		[ready, refused, t],
	);
	if (refused) return <RowNote>{t("ownersOnly")}</RowNote>;
	return (
		<div className={styles.make} data-claude-make={claude?.kind ?? ""}>
			{claude === undefined ? null : (
				<>
					<div className={styles.standing}>
						<Standing claude={claude} />
					</div>
					<SignIn claude={claude} />
				</>
			)}
			<RowNote>{t("what")}</RowNote>
		</div>
	);
}
