// One quiet line in a conversation: what it is about and the time, unfolded by a press to the whole of it. It looks as
// the automations' runs and, with Studio on, every message that isn't a person's. `data-quiet-line` says so to Studio,
// which makes one line of several in a row.
import { Message } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ExpandMoreIcon, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useId, useState } from "react";
import { messages } from "./messages.ts";
import styles from "./quiet-line.module.css";

/** The lines unfolded: they stay so while the page is open, also once their conversation is left and back. */
const unfolded = new Set<string>();

export function QuietLine({
	icon,
	words,
	committed,
	session,
	way,
	mark,
	stays = false,
	children,
}: {
	readonly icon: ReactNode;
	readonly words: string;
	readonly committed: EntryRendererProps<never>["committed"];
	readonly session: string;
	/** The session it is about. */
	readonly way?: string | undefined;
	readonly mark: Readonly<Record<`data-${string}`, string>>;
	/** It has its line at every Detail level, where others take no room at a low one. */
	readonly stays?: boolean;
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const id = useId();
	const key = committed === undefined ? undefined : `${session}:${committed.id}`;
	const [open, setOpen] = useState(key !== undefined && unfolded.has(key));
	const press = () => {
		if (key !== undefined) unfolded[open ? "delete" : "add"](key);
		setOpen(!open);
	};
	return (
		<div className={styles.quietLine} data-quiet-line={stays ? "stays" : ""} {...mark}>
			<div className={styles.quietHead}>
				<button
					aria-controls={open ? id : undefined}
					aria-expanded={open}
					className={styles.quietPress}
					onClick={press}
					type="button"
				>
					{icon}
					<span className={styles.quietWords}>{words}</span>
					<span className={styles.quietTime}>
						{" · "}
						{committed === undefined ? t("waits") : <Message.Time />}
					</span>
					<ExpandMoreIcon />
				</button>
				{open && way !== undefined ? (
					<a
						className={styles.quietWay}
						data-tung-way=""
						href={links.href({ kind: "workspace", workspace: way as WorkspaceId })}
					>
						{t("open")}
					</a>
				) : null}
			</div>
			{open ? (
				<div className={styles.quietTold} id={id}>
					{children}
				</div>
			) : null}
		</div>
	);
}
