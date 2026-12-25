// A worktree's pull request in its sheet: how it stands on GitHub, what to do next with it, and the row that says how
// a project's finished work goes out.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ArrowUpwardIcon,
	CheckIcon,
	ErrorIcon,
	ErrorLine,
	ForumIcon,
	type Held,
	HistoryIcon,
	LinkIcon,
	OpenInNewIcon,
	PickRow,
	RowNote,
	TaskAltIcon,
	useAction,
	useHeld,
	useMessages,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, useEffect, useEffectEvent, useState } from "react";
import { type Pull, type PullLook, Start, type Worktree } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./sheet.module.css";

/** How often GitHub is asked again while it has something running. */
const AGAIN = 20_000;

const failed = ({ checks }: Pull) => checks.filter(({ state }) => state === "failed");
const running = ({ checks }: Pull) => checks.filter(({ state }) => state === "running");

/** The worktree's pull request, asked for while `on`: `seen` is `undefined` until GitHub has answered. */
export function usePull(tree: Held<typeof Worktree, readonly []>["plain"], on: boolean) {
	const [seen, setSeen] = useState<PullLook>();
	const asking = useAction(tree);
	const again = useEffectEvent(async () => {
		const done = await asking.overlap((ctx) => tree.pull({}, ctx));
		if (done.kind === "done") setSeen(done.value);
	});
	useEffect(() => {
		if (on) void again();
	}, [on]);
	const pull = seen?.pull ?? undefined;
	const moves = on && pull?.state === "open" && (running(pull).length > 0 || pull.holds === "unknown");
	useEffect(() => {
		if (!moves) return;
		const timer = setInterval(() => void again(), AGAIN);
		return () => clearInterval(timer);
	}, [moves]);
	return {
		seen: on ? seen : undefined,
		error: on ? asking.error : undefined,
		/** After something was done with it: what was seen holds no more. */
		refresh: async () => {
			setSeen(undefined);
			await again();
		},
	};
}

type Line = { readonly Icon: ComponentType; readonly says: string };

/** How the request stands, one thing a line, its name first and pressed to see it on GitHub. */
export function PullLines({
	pull,
	unsent,
	base,
}: {
	readonly pull: Pull;
	readonly unsent: number;
	readonly base: string;
}) {
	const { t } = useMessages(messages);
	const lines: Line[] = [];
	if (pull.state === "merged") lines.push({ Icon: TaskAltIcon, says: t("pullMerged") });
	if (pull.state === "closed") lines.push({ Icon: WarningIcon, says: t("pullClosed") });
	if (pull.state === "open") {
		const [broken, going] = [failed(pull), running(pull)];
		const names = broken.map(({ name }) => name).join(", ");
		if (unsent > 0) lines.push({ Icon: ArrowUpwardIcon, says: t("unsent", unsent, pull.number) });
		if (broken.length > 0) lines.push({ Icon: ErrorIcon, says: t("checksFailed", broken.length, names) });
		if (going.length > 0)
			lines.push({ Icon: HistoryIcon, says: t("checksRunning", going.length, pull.checks.length) });
		else if (broken.length === 0 && pull.checks.length > 0)
			lines.push({ Icon: CheckIcon, says: t("checksPassed", pull.checks.length) });
		if (pull.comments.length > 0) {
			const who = [...new Set(pull.comments.map(({ by }) => by))].join(", ");
			lines.push({ Icon: ForumIcon, says: t("comments", pull.comments.length, who) });
		}
		const held =
			pull.holds === ""
				? undefined
				: pull.holds === "conflict"
					? t("conflicts", base)
					: pull.holds === "behind"
						? t("behindBase", base)
						: t(pull.holds);
		if (held !== undefined) lines.push({ Icon: pull.holds === "unknown" ? HistoryIcon : WarningIcon, says: held });
	}
	return (
		<>
			<RowNote Icon={LinkIcon}>
				<a
					className={styles.link}
					data-tung-worktree-pull={pull.state}
					href={pull.url}
					rel="noopener noreferrer"
					target="_blank"
				>
					{t("pullNamed", pull.number, pull.title)} <OpenInNewIcon />
				</a>
			</RowNote>
			{lines.map(({ Icon, says }) => (
				<RowNote Icon={Icon} key={says}>
					{says}
				</RowNote>
			))}
		</>
	);
}

/** Something to do with a request. */
export type Step = "open" | "more" | "update" | "checks" | "comments" | "merge";

/** What there is to do with it, the best first; `ahead`: the commits the base lacks. */
export function stepsOf({ pull, unsent }: PullLook, ahead: number): Step[] {
	if (pull === null || pull.state === "closed") return ahead > 0 ? ["open"] : [];
	// Merged as one commit, the worktree's own still count as new until it is brought up to date.
	if (pull.state === "merged") return unsent > 0 ? ["open"] : ahead > 0 ? ["update"] : [];
	const comments: Step[] = pull.comments.length > 0 ? ["comments"] : [];
	if (unsent > 0) return ["more", ...comments];
	const merge: Step[] = pull.holds === "" ? ["merge"] : [];
	if (failed(pull).length > 0) return ["checks", ...comments, ...merge];
	if (pull.holds === "conflict" || pull.holds === "behind") return ["update", ...comments];
	return [...comments, ...merge];
}

/** Whether a step waits for a person who looks for it: a merge that the checks haven't had their say on. */
export const waits = (step: Step | undefined, pull: Pull | null): boolean =>
	step === "merge" && pull !== null && running(pull).length > 0;

/** What a step is called. */
export function useStepName(pull: Pull | null, base: string): (step: Step) => string {
	const { t } = useMessages(messages);
	const n = pull?.number ?? 0;
	return (step) => {
		if (step === "open" || pull === null) return t("open");
		if (step === "more") return t("more", n);
		if (step === "update") return t("update", base);
		if (step === "checks") return t("sendChecks");
		if (step === "comments") return t("sendComments", pull.comments.length);
		return t(failed(pull).length + running(pull).length > 0 ? "mergeAnyway" : "mergePull", n);
	};
}

/** The failed checks as the agent reads them. */
export const failedOf = (pull: Pull): string =>
	failed(pull)
		.map(({ name, url }) => (url === "" ? `- ${name}` : `- ${name}: ${url}`))
		.join("\n");

/** The new comments as the agent reads them: who, where, and what they wrote as a quote. */
export const writtenOf = ({ comments }: Pull): string =>
	comments
		.map(({ by, at, says }) => `${by}${at === "" ? "" : `, on \`${at}\``}:\n${says.trim().replace(/^/gm, "> ")}`)
		.join("\n\n");

const PULLS = ["pulls"] as const;

/** Whether the project's finished work is pushed or proposed, for whoever may start sessions there. */
export function GoesRow({
	place,
	base,
	again,
}: {
	readonly place: WorkspaceId;
	readonly base: string;
	readonly again: () => Promise<void>;
}) {
	const { t } = useMessages(messages);
	const hold = useHeld(Start, { workspace: place }, PULLS);
	const start = hold.kind === "ready" ? hold.held.plain : undefined;
	const action = useAction(start);
	if (hold.kind !== "ready" || start === undefined) return null;
	return (
		<>
			<PickRow
				data={{ "data-tung-worktree-goes": hold.held.data.pulls === true ? "pull" : "main" }}
				label={t("goes")}
				onPick={async (way) => {
					const done = await action.run((ctx) => start.go({ pulls: way === "pull" }, ctx));
					if (done.kind === "done") await again();
				}}
				options={[
					{ value: "main", label: t("goesMain", base) },
					{ value: "pull", label: t("goesPull") },
				]}
				value={hold.held.data.pulls === true ? "pull" : "main"}
			/>
			<ErrorLine text={action.error} />
		</>
	);
}
