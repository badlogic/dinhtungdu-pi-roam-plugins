// The replies above the message box. A press writes one into the box at the caret; the person sends it.
import { Chip } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useState } from "react";
import { Replies, type Reply } from "./contract.ts";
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

function Suggestions({
	session,
	conversation,
	...writes
}: Writes & { readonly session: SessionId; readonly conversation: ConversationKey }) {
	const hold = useHeld(Replies, { session, conversation }, READ);
	const suggested = hold.kind === "ready" ? hold.held.data.suggested : null;
	if (!suggested) return null;
	return <Pills key={suggested.answer} replies={suggested.replies} {...writes} />;
}

function Pills({ replies, insert, focus }: Writes & { readonly replies: readonly Reply[] }) {
	const { t } = useMessages(messages);
	const [written, setWritten] = useState<readonly Reply[]>([]);
	const left = replies.filter((reply) => !written.includes(reply));
	if (left.length === 0) return null;
	const write = (reply: Reply) => {
		insert(reply.message);
		setWritten([...written, reply]);
		// On a touch screen the focus would raise the keyboard over what was just written.
		if (!matchMedia("(pointer: coarse)").matches) focus();
	};
	return (
		<fieldset aria-label={t("suggested")} className={styles.pills} data-tung-replies="">
			{left.map((reply) => (
				<Chip.Root
					className={styles.pill}
					key={reply.message}
					render={<button onClick={() => write(reply)} title={reply.message} type="button" />}
					variant="soft"
				>
					<Chip.Label>{reply.label}</Chip.Label>
				</Chip.Root>
			))}
		</fieldset>
	);
}
