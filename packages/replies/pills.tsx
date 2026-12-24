// The replies above the message box: a press sends one as the pill says it; with Alt it goes into the box to edit.
import { Chip } from "@earendil-works/elanor-react";
import { type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	type Access,
	ArrowUpwardIcon,
	ErrorLine,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type MouseEvent, useState } from "react";
import { Replies } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./pills.module.css";

type Writes = Pick<ComposerButtonProps, "insert" | "focus">;

export function ReplyPills({ where, insert, focus }: ComposerButtonProps) {
	const { session, conversation } = where;
	// A new session's composer: nothing was answered yet.
	if (session === undefined || conversation === undefined) return null;
	return <Suggestions conversation={conversation} focus={focus} insert={insert} session={session} />;
}

const READ = ["suggested"] as const;
const NO_READ = [] as const;

function Suggestions({
	session,
	conversation,
	...writes
}: Writes & { readonly session: SessionId; readonly conversation: ConversationKey }) {
	const hold = useHeld(Replies, { session, conversation }, READ);
	// The composer's own hold of the conversation, for its Send.
	const feed = useHeld(AgentConversation, { session, conversation }, NO_READ);
	const suggested = hold.kind === "ready" ? hold.held.data.suggested : null;
	const send = feed.kind === "ready" ? feed.held.can.send : undefined;
	if (!suggested || send === undefined) return null;
	return <Pills key={suggested.answer} replies={suggested.replies} send={send} {...writes} />;
}

function Pills({
	replies,
	send,
	insert,
	focus,
}: Writes & { readonly replies: readonly string[]; readonly send: Access<typeof AgentConversation, "send"> }) {
	const { t } = useMessages(messages);
	const action = useAction(send);
	const [sent, setSent] = useState(false);
	if (sent) return null;
	const press = async (reply: string, event: MouseEvent) => {
		if (event.altKey) {
			insert(reply);
			focus();
			return;
		}
		const done = await action.run((ctx) =>
			send.submit({ parts: [reply], whenBusy: "steer", requestId: uuidv7() }, ctx),
		);
		if (done.kind === "done") setSent(true);
	};
	return (
		<div className={styles.replies} data-tung-replies="">
			<ErrorLine text={action.error} />
			<fieldset
				aria-label={t("suggested")}
				className={styles.pills}
				disabled={action.pending}
				// A mouse's wheel turns only up and down.
				onWheel={(event) => {
					if (event.deltaX === 0) event.currentTarget.scrollLeft += event.deltaY;
				}}
			>
				{replies.map((reply) => (
					<Chip.Root
						className={styles.pill}
						key={reply}
						render={<button onClick={(event) => press(reply, event)} title={t("hint")} type="button" />}
						variant="soft"
					>
						<span className={styles.arrow}>
							<ArrowUpwardIcon />
						</span>
						<Chip.Label>{reply}</Chip.Label>
					</Chip.Root>
				))}
			</fieldset>
		</div>
	);
}
