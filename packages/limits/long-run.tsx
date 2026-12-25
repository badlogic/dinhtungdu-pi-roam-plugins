// What a command is about that runs for a while: a quiet line under the message field, and the same words for other
// plugins' cards.
import { type SessionId, sessionOf } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ROOT_MAIN } from "@earendil-works/pi-roam/v1/sessions";
import { TerminalIcon, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps, EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useState } from "react";
import styles from "./limits.module.css";
import { runningIn, WHILE } from "./long.ts";
import { messages } from "./messages.ts";

const VIEW = ["view"] as const;
/** When the page first saw a call, for as long as it is open. */
const seen = new Map<string, number>();

function useWords(session: SessionId, conversation: ConversationKey): string | undefined {
	const { t } = useMessages(messages);
	const hold = useHeld(AgentConversation, { session, conversation }, VIEW);
	const running = runningIn(hold.kind === "ready" ? hold.held.data.view : null, seen, Date.now());
	const [now, setNow] = useState(Date.now);
	const call = running?.call;
	useEffect(() => {
		if (call === undefined) return;
		const timer = setInterval(() => setNow(Date.now()), 5_000);
		return () => clearInterval(timer);
	}, [call]);
	if (running === undefined) return undefined;
	const ms = Math.max(now, Date.now()) - running.since;
	return ms < WHILE ? undefined : t("runs", running.about, Math.floor(ms / 60_000));
}

export function LongRunHere({ where }: ComposerButtonProps) {
	return where.session === undefined || where.conversation === undefined ? null : (
		<Line conversation={where.conversation} session={sessionOf(where.workspace)} />
	);
}

function Line({ session, conversation }: { readonly session: SessionId; readonly conversation: ConversationKey }) {
	const words = useWords(session, conversation);
	return words === undefined ? null : (
		<div className={styles.line} data-limits-long="" ref={asHighAsTheIcons}>
			<TerminalIcon />
			<span>{words}</span>
		</div>
	);
}

/** Coding's icons at the other end of the row are as high as the look and the screen have them: level with them. */
function asHighAsTheIcons(line: HTMLElement | null): void {
	const icons = line?.closest("[data-main-foot]")?.querySelector<HTMLElement>("[data-coding-here]");
	if (line && icons) line.style.blockSize = `${icons.offsetHeight}px`;
}

export function LongRunWords({ session, children }: { readonly session: SessionId; readonly children: ReactNode }) {
	return useWords(session, ROOT_MAIN) ?? children;
}

/** A run that was given up says so where its answer would stand. */
export function GaveUpSaid(_props: EntryRendererProps<{ minutes: number }>) {
	const { t } = useMessages(messages);
	return (
		<p className={styles.gaveUp} data-limits-gave-up="">
			{t("gaveUp")}
		</p>
	);
}
