// One step of the tour: where it is among the others, what it says, its files with what changed in them, the ways back
// and on, and a comment, which goes to the agent as the person's message (`comment.tsx`).
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey, Location } from "@earendil-works/pi-roam/v1/harness";
import {
	ChatBubbleIcon,
	CheckIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { ChangesPaneToken } from "@earendil-works/pi-roam/v1/web/vcs";
import { useState } from "react";
import { Comment, type Draft, useSend } from "./comment.tsx";
import type { Step } from "./contract.ts";
import { FileChange } from "./file-change.tsx";
import { messages } from "./messages.ts";
import type { Change, Review } from "./read.ts";
import { commentOn } from "./rules.ts";
import styles from "./tour.module.css";

/** Files shown open: a person sees at once what a step is about, and a long one isn't a wall. */
const OPEN_FILES = 6;
const OPEN_LINES = 300;

export function StepView({
	step,
	number,
	count,
	change,
	since,
	go,
	draft,
	onDraft,
	review,
	location,
	session,
	conversation,
}: {
	readonly step: Step;
	readonly number: number;
	readonly count: number;
	readonly change: Change;
	readonly since: readonly string[];
	/** Shows step `to`, or the overview. */
	readonly go: (to: number | undefined) => void;
	readonly draft: Draft;
	readonly onDraft: (draft: Draft) => void;
	readonly review: Review;
	readonly location: Location;
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}) {
	const { t } = useMessages(messages);
	const side = useSessionSide();
	const send = useSend(session, conversation);
	/** The step a comment was sent on: another one says nothing of it. */
	const [sent, setSent] = useState<number>();
	const title = step.rest ? t("rest") : step.title;
	const entries = step.files.flatMap((path) => change.entries.filter((entry) => entry.path === path));
	return (
		<div className={styles.pane} data-tung-tour={number}>
			<header className={styles.top}>
				<Button
					className={styles.plain}
					data-tung-tour-overview=""
					density="compact"
					hierarchy="tertiary"
					iconStart={<ChevronLeftIcon />}
					onClick={() => go(undefined)}
				>
					{t("overview")}
				</Button>
				<span aria-live="polite" className={styles.quiet}>
					{t("of", number, count)}
				</span>
				<span aria-hidden="true" className={styles.progress} data-tung-tour-progress="">
					{Array.from({ length: count }, (_, at) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: they are the steps' numbers.
						<span data-at={at + 1 === number ? "here" : at + 1 < number ? "before" : "after"} key={at} />
					))}
				</span>
			</header>
			{/* Each step begins at its top; the buttons under it stay, and with them the keyboard's focus. */}
			<div className={styles.scroll} key={number}>
				<h2 className={styles.title}>{title}</h2>
				<p className={styles.text}>{step.rest ? t("restText") : step.text}</p>
				<div className={styles.files}>
					{entries.map((entry, at) => (
						<FileChange
							change={change}
							entry={entry}
							key={entry.path}
							location={location}
							opened={at < OPEN_FILES && entry.additions + entry.deletions <= OPEN_LINES}
							review={review}
							since={since.includes(entry.path)}
						/>
					))}
				</div>
				{side === undefined ? null : (
					<Button
						className={styles.plain}
						data-tung-tour-changes=""
						density="compact"
						hierarchy="tertiary"
						iconEnd={<ChevronRightIcon />}
						onClick={() => side.open(ChangesPaneToken, conversation)}
					>
						{t("changes")}
					</Button>
				)}
			</div>
			{draft.open ? (
				<Comment
					draft={draft}
					key={number}
					messageOf={(words) => commentOn({ title, files: step.files }, { number, words })}
					onDraft={onDraft}
					onSent={() => setSent(number)}
					send={send}
					title={title}
				/>
			) : (
				<footer className={styles.foot}>
					<Button
						data-studio-ends=""
						data-tung-tour-back=""
						hierarchy="secondary"
						onClick={() => go(number === 1 ? undefined : number - 1)}
					>
						{t("back")}
					</Button>
					{send === undefined ? null : (
						<Button
							aria-live="polite"
							className={styles.plain}
							data-tung-tour-say=""
							data-tung-tour-sent={sent === number ? "" : undefined}
							hierarchy="tertiary"
							iconStart={sent === number ? <CheckIcon /> : <ChatBubbleIcon />}
							onClick={() => onDraft({ ...draft, open: true })}
						>
							{t(sent === number ? "sent" : "comment")}
						</Button>
					)}
					<Button
						className={styles.next}
						data-studio-ends=""
						data-tung-tour-next=""
						onClick={() => go(number === count ? undefined : number + 1)}
					>
						{t(number === count ? "done" : "next")}
					</Button>
				</footer>
			)}
		</div>
	);
}
