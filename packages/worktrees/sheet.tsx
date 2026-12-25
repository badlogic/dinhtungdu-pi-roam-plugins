// A worktree's sheet: how it stands, and the one thing to do next with it.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ActionRow,
	CallSplitIcon,
	ConfirmSheet,
	ErrorLine,
	type Held,
	RowList,
	RowNote,
	RowSheet,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import type { LandAnswer, Look, Now, Worktree } from "./contract.ts";
import { messages } from "./messages.ts";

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
				<>
					{problem === "" ? null : <RowNote>{t("problem", problem)}</RowNote>}
					<RowNote>{t("moveText")}</RowNote>
					<ErrorLine text={action.error} />
					<RowList>
						<ActionRow
							data={{ "data-tung-worktree-begin": "" }}
							disabled={action.pending}
							label={t("moveAct")}
							onChoose={async () => {
								const done = await action.run((ctx) => tree.begin({}, ctx));
								if (done.kind === "done") close();
							}}
						/>
					</RowList>
				</>
			)}
		</RowSheet>
	);
}

const NO_READ = [] as const;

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
	const lines =
		look === undefined
			? [t("looking")]
			: [
					look.dirty > 0 ? t("uncommitted", look.dirty) : "",
					look.ahead > 0 ? t("ahead", look.ahead, base) : "",
					look.behind > 0 ? t("behind", look.behind, base) : "",
				].filter((line) => line !== "");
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
	return (
		<RowSheet
			data={{ "data-tung-worktree-sheet": "tree" }}
			Icon={CallSplitIcon}
			line={t("line", now.branch, base)}
			onClose={onClose}
			title={now.name}
		>
			{({ close }) => (
				<>
					<RowNote>
						<span data-tung-worktree-standing="">
							{said !== "" ? said : lines.length === 0 ? t("clean", base) : lines.join(" ")}
						</span>
					</RowNote>
					{conflict === undefined ? null : <RowNote>{t("conflict", conflict.files.join(", "))}</RowNote>}
					<ErrorLine text={action.error ?? why} />
					<RowList>
						{conflict !== undefined && send !== undefined ? (
							<ActionRow
								data={{ "data-tung-worktree-resolve": "" }}
								disabled={action.pending}
								label={t("resolve")}
								onChoose={() => ask(t("askResolve", base, conflict.files.join(", ")), close)}
							/>
						) : null}
						{look !== undefined && look.dirty > 0 && send !== undefined ? (
							<ActionRow
								data={{ "data-tung-worktree-commit": "" }}
								disabled={action.pending}
								label={t("commit")}
								onChoose={() => ask(t("askCommit"), close)}
							/>
						) : null}
						{look !== undefined && look.dirty === 0 && look.ahead > 0 && conflict === undefined ? (
							<ActionRow
								data={{ "data-tung-worktree-land": "" }}
								disabled={action.pending}
								label={action.pending ? t("landing") : t(look.shared ? "push" : "merge", base)}
								onChoose={land}
							/>
						) : null}
						{look !== undefined && look.dirty === 0 && look.behind > 0 && conflict === undefined ? (
							<ActionRow
								data={{ "data-tung-worktree-update": "" }}
								disabled={action.pending}
								label={t("update", base)}
								onChoose={update}
								plain
							/>
						) : null}
						<ActionRow
							danger
							data={{ "data-tung-worktree-leave": "" }}
							disabled={action.pending || look === undefined}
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
				</>
			)}
		</RowSheet>
	);
}
