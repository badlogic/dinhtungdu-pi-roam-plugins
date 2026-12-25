// One step of the tour: what it says, its files with what changed in them, the ways back and on, and a comment, which
// goes to the agent as the person's message.
import { Button, TextArea } from "@earendil-works/elanor-react";
import { type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import type { ConversationKey, Location } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ChatBubbleIcon,
	CheckIcon,
	ChevronLeftIcon,
	ErrorLine,
	RowNote,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { ChangesPaneToken } from "@earendil-works/pi-roam/v1/web/vcs";
import { type ReactNode, useState } from "react";
import type { Step } from "./contract.ts";
import { FileChange } from "./file-change.tsx";
import { messages } from "./messages.ts";
import type { Change, Review } from "./read.ts";
import { commentOn } from "./rules.ts";
import styles from "./tour.module.css";

const NONE = [] as const;

/** Files shown open: a person sees at once what a step is about, and a long one isn't a wall. */
const OPEN_FILES = 6;
const OPEN_LINES = 300;

export function StepView({
	step,
	number,
	count,
	change,
	since,
	notes,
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
	readonly notes: ReactNode;
	/** Shows step `to`, or the overview. */
	readonly go: (to: number | undefined) => void;
	readonly draft: string;
	readonly onDraft: (words: string) => void;
	readonly review: Review;
	readonly location: Location;
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}) {
	const { t } = useMessages(messages);
	const side = useSessionSide();
	const feed = useHeld(AgentConversation, { session, conversation }, NONE);
	const send = feed.kind === "ready" ? feed.held.can.send : undefined;
	const action = useAction(send);
	const [writing, setWriting] = useState(draft !== "");
	const [sent, setSent] = useState(false);
	const title = step.rest ? t("rest") : step.title;
	const entries = step.files.flatMap((path) => change.entries.filter((entry) => entry.path === path));
	const tell = async () => {
		const text = commentOn({ title, files: step.files }, { number, words: draft });
		const done = await action.run(async (ctx) =>
			send?.submit({ parts: [text], whenBusy: "followUp", requestId: uuidv7() }, ctx),
		);
		if (done.kind !== "done") return;
		onDraft("");
		setWriting(false);
		setSent(true);
	};
	return (
		<div className={styles.pane} data-tung-tour={number}>
			<div className={styles.top}>
				<Button
					data-tung-tour-overview=""
					density="compact"
					hierarchy="tertiary"
					iconStart={<ChevronLeftIcon />}
					onClick={() => go(undefined)}
				>
					{t("overview")}
				</Button>
				<span className={styles.quiet}>{t("of", number, count)}</span>
			</div>
			<div className={styles.scroll}>
				{notes}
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
						className={styles.again}
						data-tung-tour-changes=""
						density="compact"
						hierarchy="tertiary"
						onClick={() => side.open(ChangesPaneToken, conversation)}
					>
						{t("changes")}
					</Button>
				)}
			</div>
			<footer className={styles.foot}>
				{writing ? (
					<div className={styles.comment} data-tung-tour-comment="">
						<TextArea
							aria-label={t("commentLabel", title)}
							autoFocus
							onKeyDown={(event) => {
								if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && draft.trim() !== "")
									void tell();
							}}
							onValueChange={onDraft}
							rows={3}
							value={draft}
						/>
						<p className={styles.quiet}>{t("commentHint")}</p>
						<ErrorLine text={action.error} />
						<div className={styles.ways}>
							<Button hierarchy="tertiary" onClick={() => setWriting(false)}>
								{t("cancel")}
							</Button>
							<Button
								className={styles.next}
								data-tung-tour-send=""
								disabled={draft.trim() === ""}
								onClick={() => void tell()}
								pending={action.pending}
							>
								{t("send")}
							</Button>
						</div>
					</div>
				) : (
					<>
						{sent ? (
							<div aria-live="polite" data-tung-tour-sent="">
								<RowNote Icon={CheckIcon}>{t("sent")}</RowNote>
							</div>
						) : null}
						<div className={styles.ways}>
							<Button
								data-tung-tour-back=""
								hierarchy="secondary"
								onClick={() => go(number === 1 ? undefined : number - 1)}
							>
								{t("back")}
							</Button>
							{send === undefined ? null : (
								<Button
									data-tung-tour-say=""
									hierarchy="tertiary"
									iconStart={<ChatBubbleIcon />}
									onClick={() => {
										setSent(false);
										setWriting(true);
									}}
								>
									{t("comment")}
								</Button>
							)}
							<Button
								className={styles.next}
								data-tung-tour-next=""
								onClick={() => go(number === count ? undefined : number + 1)}
							>
								{t(number === count ? "done" : "next")}
							</Button>
						</div>
					</>
				)}
			</footer>
		</div>
	);
}
