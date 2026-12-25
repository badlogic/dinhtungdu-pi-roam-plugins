// A comment on a step, where the ways on stood: one line that grows as it is written in, with the way out before it and
// Send after it, as in Pi's own message field. Nothing stands under it, so a phone's keyboard hides none of it.
import { IconButton, TextArea } from "@earendil-works/elanor-react";
import { type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { ArrowUpwardIcon, CloseIcon, ErrorLine, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import styles from "./tour.module.css";

/** What a comment says before it is sent, and whether it is being written: going to another step loses neither. */
export type Draft = { readonly words: string; readonly open: boolean };
export const NO_DRAFT: Draft = { words: "", open: false };

const NONE = [] as const;

/** What sends the agent a message, for whoever may write to it. */
export function useSend(session: SessionId, conversation: ConversationKey) {
	const feed = useHeld(AgentConversation, { session, conversation }, NONE);
	return feed.kind === "ready" ? feed.held.can.send : undefined;
}

/** On a phone Enter begins a line, as in Pi's own field: Send is beside it. */
const TOUCH_ONLY = "(pointer: coarse) and (not (any-pointer: fine))";

export function Comment({
	title,
	draft,
	onDraft,
	messageOf,
	send,
	onSent,
}: {
	readonly title: string;
	readonly draft: Draft;
	readonly onDraft: (draft: Draft) => void;
	/** What the agent gets for the words written. */
	readonly messageOf: (words: string) => string;
	readonly send: ReturnType<typeof useSend>;
	readonly onSent: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(send);
	const { words } = draft;
	const ready = words.trim() !== "" && send !== undefined && !action.pending;
	const close = () => onDraft({ words, open: false });
	const tell = async () => {
		if (!ready) return;
		const parts = [messageOf(words)];
		const done = await action.run((ctx) => send.submit({ parts, whenBusy: "followUp", requestId: uuidv7() }, ctx));
		if (done.kind !== "done") return;
		onDraft(NO_DRAFT);
		onSent();
	};
	return (
		<footer className={styles.foot} data-tung-tour-comment="">
			{action.error === undefined ? null : (
				<div className={styles.wide}>
					<ErrorLine text={action.error} />
				</div>
			)}
			<IconButton aria-label={t("cancel")} className={styles.beside} density="default" onClick={close}>
				<CloseIcon />
			</IconButton>
			<TextArea
				aria-label={t("commentLabel", title)}
				autoFocus
				className={styles.field}
				onKeyDown={(event) => {
					if (event.key === "Escape") {
						event.stopPropagation();
						close();
					}
					if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
					if (!(event.metaKey || event.ctrlKey) && matchMedia(TOUCH_ONLY).matches) return;
					event.preventDefault();
					void tell();
				}}
				onValueChange={(now) => onDraft({ words: now, open: true })}
				placeholder={t("commentHint")}
				rows={1}
				value={words}
			/>
			<IconButton
				aria-label={t("send")}
				className={styles.beside}
				data-tung-tour-send=""
				density="default"
				disabled={!ready}
				hierarchy="primary"
				onClick={() => void tell()}
			>
				<ArrowUpwardIcon />
			</IconButton>
		</footer>
	);
}
