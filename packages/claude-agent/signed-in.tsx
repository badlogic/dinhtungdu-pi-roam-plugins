// How the Claude Code on this machine stands, and what to do where it can't answer yet: one command, run elsewhere.
import { CopyButton, Text } from "@earendil-works/elanor-react";
import { RowList, RowNote, useMessages, ValueRow } from "@earendil-works/pi-roam/v1/web";
import styles from "./claude.module.css";
import type { ClaudeCode } from "./contract.ts";
import { messages } from "./messages.ts";

/** In one line, with a dot: green, or amber where it waits on the person. */
export function Standing({ claude }: { readonly claude: ClaudeCode }) {
	const { t } = useMessages(messages);
	const said =
		claude.kind !== "signedIn"
			? t(claude.kind)
			: claude.by === "use"
				? t("byUse")
				: claude.plan === undefined
					? t("planUnnamed")
					: t("plan", claude.plan);
	return (
		<Text data-claude-standing={claude.kind}>
			<span className={styles.dot} data-ok={claude.kind === "signedIn" ? "" : undefined} />
			{said}
		</Text>
	);
}

/** The command that signs Claude Code in; nothing once it is. */
export function SignIn({ claude }: { readonly claude: ClaudeCode }) {
	const { t } = useMessages(messages);
	if (claude.kind === "signedIn") return null;
	return (
		<>
			<RowList data={{ "data-claude-sign-in": "" }}>
				<ValueRow
					control={<CopyButton aria-label={t("copy")} copiedLabel={t("copied")} value={t("command")} />}
					label={<code className={styles.command}>{t("command")}</code>}
				/>
			</RowList>
			<RowNote>{t(claude.kind === "missing" ? "missingHow" : "signedOutHow")}</RowNote>
		</>
	);
}
