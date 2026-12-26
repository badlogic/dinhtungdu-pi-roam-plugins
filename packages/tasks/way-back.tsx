// Under the message field, while a decision is open and its card out of sight: one press back to it, the oldest first.
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ArrowUpwardIcon, type Held, useAction, useComponent, useMessages } from "@earendil-works/pi-roam/v1/web";
import { TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { cardOf, useOutOfSight } from "./cards.ts";
import type { TasksId, TasksKind } from "./contract.ts";
import styles from "./decision.module.css";
import { messages } from "./messages.ts";
import type { Decision } from "./shapes.ts";

type Run = NonNullable<Held<typeof TasksKind.contract, readonly []>["can"]["run"]>;
type Entry = ComponentProps<typeof TranscriptEntryLink>["entry"];

/** How long a card may take to come into the page before it counts as out of sight (ms). */
const SETTLES = 600;

export function WayBack({
	list,
	decisions,
	run,
	session,
	conversation,
}: {
	readonly list: TasksId;
	readonly decisions: readonly Decision[];
	readonly run: Run;
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}) {
	const { t } = useMessages(messages);
	const action = useAction(run);
	const link = useComponent(TranscriptEntryLink);
	const [target] = useOutOfSight(list, decisions);
	const id = target?.id;
	/** The entry to go to, once it is known. */
	const [entry, setEntry] = useState<number>();
	const [settled, setSettled] = useState(false);
	useEffect(() => {
		setSettled(false);
		if (id === undefined) return;
		const timer = setTimeout(() => setSettled(true), SETTLES);
		return () => clearTimeout(timer);
	}, [id]);
	if (id === undefined || !settled) return null;
	const go = async () => {
		const card = cardOf(list, id);
		if (card !== undefined) {
			reach(card);
			return;
		}
		const found = await action.run((ctx) =>
			run.find({ decision: id, session: session as string as WorkspaceId }, ctx),
		);
		if (found.kind === "done" && found.value.entry !== 0) setEntry(found.value.entry);
	};
	return (
		<>
			<button
				className={styles.back}
				data-studio-rests=""
				data-tung-way-back={id}
				onClick={() => void go()}
				type="button"
			>
				<ArrowUpwardIcon />
				{t("toDecision")}
			</button>
			{entry === undefined || link === undefined ? null : (
				<TranscriptEntryLink conversation={conversation} entry={entry as Entry} session={session}>
					{(href) => <Follow done={() => setEntry(undefined)} href={href} />}
				</TranscriptEntryLink>
			)}
		</>
	);
}

/** Frames it is looked for again: a list that keeps to its end takes the first step back. */
const TRIES = 8;

function reach(card: HTMLElement, left = TRIES): void {
	card.scrollIntoView({ block: "center" });
	if (left > 0) requestAnimationFrame(() => reach(card, left - 1));
}

/** Goes where a link leads, as its press would. */
function Follow({ href, done }: { readonly href: string; readonly done: () => void }) {
	const at = useRef<HTMLAnchorElement>(null);
	const latest = useRef(done);
	useEffect(() => {
		at.current?.click();
		latest.current();
	}, []);
	return (
		<a hidden href={href} ref={at}>
			{href}
		</a>
	);
}
