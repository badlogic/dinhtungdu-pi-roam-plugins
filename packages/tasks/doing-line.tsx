// What a session's agent is at, or last said, live and in one line.
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { AgentConversation, ROOT_MAIN } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import { useMemo } from "react";
import { type Doing, doingOf } from "./doing.ts";
import { messages } from "./messages.ts";
import styles from "./work.module.css";

const VIEW = ["view"] as const;

/** `now` in words. */
export function useDoingWords(): (now: Doing | undefined) => string {
	const { t } = useMessages(messages);
	return (now) =>
		now === undefined
			? t("thinking")
			: now.kind === "said"
				? now.text
				: now.kind === "script"
					? t("script")
					: t(now.verb, now.what);
}

export function DoingLine({ session, working }: { readonly session: WorkspaceId; readonly working: boolean }) {
	const words = useDoingWords();
	const hold = useHeld(AgentConversation, { session: sessionOf(session), conversation: ROOT_MAIN }, VIEW);
	const view = hold.kind === "ready" ? hold.held.data.view : null;
	const now = useMemo(() => doingOf(view), [view]);
	return (
		<>
			{working ? <WorkingMark working /> : null}
			<span className={styles.said}>{working || now !== undefined ? words(now) : ""}</span>
		</>
	);
}
