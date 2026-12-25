// A worktree's sheet: how it stands, and the one thing to do next with it.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ActionRow,
	ArrowDownwardIcon,
	ArrowUpwardIcon,
	CallSplitIcon,
	CheckIcon,
	ConfirmSheet,
	DeleteIcon,
	DownloadIcon,
	EditIcon,
	ErrorLine,
	type Held,
	HistoryIcon,
	RowList,
	RowNote,
	RowSheet,
	useAction,
	useHeld,
	useMessages,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, type ReactNode, useState } from "react";
import type { LandAnswer, Look, Now, Worktree } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./sheet.module.css";

type Tree = Held<typeof Worktree, readonly []>["plain"];

/** The way into a worktree, for a session that has none. */
export function MoveSheet({
	tree,
	problem,
	onClose,
}: {
	readonly tree: Tree;
	readonly problem: string;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(tree);
	return (
		<RowSheet
			data={{ "data-tung-worktree-sheet": "move" }}
			Icon={CallSplitIcon}
			line={undefined}
			onClose={onClose}
			title={t("moveTitle")}
		>
			{({ close }) => (
				<div className={styles.body}>
					{problem === "" ? null : <RowNote>{t("problem", problem)}</RowNote>}
					<RowNote>{t("moveText")}</RowNote>
					<ErrorLine text={action.error} />
					<Next
						data={{ "data-tung-worktree-begin": "" }}
						onPress={async () => {
							const done = await action.run((ctx) => tree.begin({}, ctx));
							if (done.kind === "done") close();
						}}
						pending={action.pending}
					>
						{t("moveAct")}
					</Next>
				</div>
			)}
		</RowSheet>
	);
}

/** The one thing to do next. */
function Next({
	children,
	data,
	pending,
	onPress,
}: {
	readonly children: ReactNode;
	readonly data: Readonly<Record<`data-${string}`, string>>;
	readonly pending: boolean;
	readonly onPress: () => void;
}) {
	return (
		<Button {...data} className={styles.next} onClick={onPress} pending={pending}>
			{children}
		</Button>
	);
}

const NO_READ = [] as const;

/** One thing of how the copy stands. */
type Line = { readonly Icon: ComponentType; readonly says: string };

type Conflict = Extract<LandAnswer, { readonly kind: "conflict" }>;

export function TreeSheet({
	tree,
	now,
	look,
	why,
	again,
	session,
	conversation,
	onClose,
}: {
	readonly tree: Tree;
	readonly now: Now;
	/** How it stood when last looked at. */
	readonly look: Look | undefined;
	/** Why it couldn't be looked at. */
	readonly why: string | undefined;
	readonly again: () => Promise<void>;
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(tree);
	const feed = useHeld(AgentConversation, { session, conversation }, NO_READ);
	const send = feed.kind === "ready" ? feed.held.can.send : undefined;
	const [said, setSaid] = useState("");
	const [conflict, setConflict] = useState<Conflict>();
	const [leaving, setLeaving] = useState(false);
	const { base } = now;
	const lines: readonly Line[] =
		said !== ""
			? [{ Icon: CheckIcon, says: said }]
			: look === undefined
				? [{ Icon: HistoryIcon, says: t("looking") }]
				: [
						...(look.dirty > 0 ? [{ Icon: EditIcon, says: t("uncommitted", look.dirty) }] : []),
						...(look.ahead > 0 ? [{ Icon: ArrowUpwardIcon, says: t("ahead", look.ahead, base) }] : []),
						...(look.behind > 0 ? [{ Icon: ArrowDownwardIcon, says: t("behind", look.behind, base) }] : []),
					];
	const standing = lines.length === 0 ? [{ Icon: CheckIcon, says: t("clean", base) }] : lines;
	const lost =
		look === undefined || (look.dirty === 0 && look.ahead === 0)
			? undefined
			: [look.dirty > 0 ? t("uncommitted", look.dirty) : "", look.ahead > 0 ? t("ahead", look.ahead, base) : ""]
					.filter((line) => line !== "")
					.join(" ");
	const land = async () => {
		setSaid("");
		setConflict(undefined);
		const done = await action.run((ctx) => tree.land({}, ctx));
		if (done.kind !== "done") return;
		const { value } = done;
		if (value.kind === "conflict") setConflict(value);
		else setSaid(t(!value.pushed ? "landedHere" : value.local ? "landed" : "landedApart", value.commits, base));
		await again();
	};
	const update = async () => {
		setSaid("");
		setConflict(undefined);
		const done = await action.run((ctx) => tree.update({}, ctx));
		if (done.kind !== "done") return;
		if (done.value.kind === "conflict") setConflict(done.value);
		else setSaid(t("updated"));
		await again();
	};
	/** Says `words` to the agent as the person, and shows the conversation. */
	const ask = async (words: string, close: () => void) => {
		const done = await action.run(async (ctx) =>
			send?.submit({ parts: [words], whenBusy: "followUp", requestId: uuidv7() }, ctx),
		);
		if (done.kind === "done") close();
	};
	/** The first of these that there is to do. */
	const next = (close: () => void) => {
		const { pending } = action;
		if (conflict !== undefined)
			return send === undefined ? null : (
				<Next
					data={{ "data-tung-worktree-resolve": "" }}
					onPress={() => ask(t("askResolve", base, conflict.files.join(", ")), close)}
					pending={pending}
				>
					{t("resolve")}
				</Next>
			);
		if (look === undefined) return null;
		if (look.dirty > 0)
			return send === undefined ? null : (
				<Next
					data={{ "data-tung-worktree-commit": "" }}
					onPress={() => ask(t("askCommit"), close)}
					pending={pending}
				>
					{t("commit")}
				</Next>
			);
		if (look.ahead > 0)
			return (
				<Next data={{ "data-tung-worktree-land": "" }} onPress={land} pending={pending}>
					{t(look.shared ? "push" : "merge", base)}
				</Next>
			);
		return null;
	};
	return (
		<RowSheet
			data={{ "data-tung-worktree-sheet": "tree" }}
			Icon={CallSplitIcon}
			line={t("line", now.branch, base)}
			onClose={onClose}
			title={now.name}
		>
			{({ close }) => (
				<div className={styles.body}>
					<div className={styles.standing} data-tung-worktree-standing="">
						{standing.map(({ Icon, says }) => (
							<RowNote Icon={Icon} key={says}>
								{says}
							</RowNote>
						))}
						{conflict === undefined ? null : (
							<RowNote Icon={WarningIcon}>{t("conflict", conflict.files.join(", "))}</RowNote>
						)}
					</div>
					<ErrorLine text={action.error ?? why} />
					{next(close)}
					<RowList>
						{look !== undefined && look.dirty === 0 && look.behind > 0 && conflict === undefined ? (
							<ActionRow
								data={{ "data-tung-worktree-update": "" }}
								disabled={action.pending}
								Icon={DownloadIcon}
								label={t("update", base)}
								onChoose={update}
								plain
							/>
						) : null}
						<ActionRow
							danger
							data={{ "data-tung-worktree-leave": "" }}
							disabled={action.pending || look === undefined}
							Icon={DeleteIcon}
							label={t("leave")}
							onChoose={() => setLeaving(true)}
						/>
					</RowList>
					{leaving ? (
						<ConfirmSheet
							act={t("leave")}
							data={{ "data-tung-worktree-sheet": "leave" }}
							onClose={() => setLeaving(false)}
							onConfirm={async (ctx) => {
								await tree.leave({}, ctx);
								close();
							}}
							text={lost === undefined ? t("leaveClean") : t("leaveLoses", lost)}
							title={t("leaveTitle")}
						/>
					) : null}
				</div>
			)}
		</RowSheet>
	);
}
