// What a pill over the message box can do of this plugin's, for `tung.replies`: the page's half. The server's says when it
// fits (`replies.ts`).
import { BACKGROUND_CONTEXT, invalid, type MessageData, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { CallSplitIcon, PublishedWithChangesIcon, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { Worktree } from "./contract.ts";
import { messages } from "./messages.ts";
import type { PillAction } from "./pills.web.ts";
import { LAND, LAND_AWAY, PULL } from "./plugin.ts";

const NOW = ["now"] as const;

/** Puts the session's commits on the branch they came from; it says so by `said`, and fails where both sides changed. */
const landing =
	(said: (base: string) => MessageData): PillAction["use"] =>
	({ session }) => {
		const hold = useHeld(Worktree, { session }, NOW);
		if (hold.kind === "loading") return "wait";
		const base = hold.kind === "ready" ? hold.held.data.now?.base : undefined;
		if (hold.kind !== "ready" || base === undefined) return undefined;
		const { land } = hold.held.plain;
		return {
			run: async (context) => {
				const done = await land({}, context);
				if (done.kind === "conflict")
					throw invalid("args", "worktrees: conflict", {
						message: messages.message("conflict", done.files.join(", ")),
					});
				return { said: said(base) };
			},
		};
	};

/** Its pull request's page, once GitHub said which: looked up as the pill comes, as a link has to be there at the press. */
const usePull: PillAction["use"] = ({ session }) => {
	const hold = useHeld(Worktree, { session }, NOW);
	const pull = hold.kind === "ready" ? hold.held.plain.pull : undefined;
	const [found, setFound] = useState<{ readonly number: number; readonly url: string } | null>();
	useEffect(() => {
		if (pull === undefined) return;
		const gone = new AbortController();
		pull({}, withAbortSignal(gone.signal, BACKGROUND_CONTEXT)).then(
			(look) => !gone.signal.aborted && setFound(look.pull),
			() => !gone.signal.aborted && setFound(null),
		);
		return () => gone.abort();
	}, [pull]);
	if (hold.kind === "loading" || (pull !== undefined && found === undefined)) return "wait";
	return found ? { title: messages.message("pillPull", found.number), href: found.url } : undefined;
};

export const PILLS: readonly PillAction[] = [
	{
		id: LAND_AWAY,
		title: messages.message("pillLandAway"),
		icon: PublishedWithChangesIcon,
		archives: true,
		use: landing((base) => messages.message("pillLandedAway", base)),
	},
	{
		id: LAND,
		title: messages.message("pillLand"),
		icon: PublishedWithChangesIcon,
		use: landing((base) => messages.message("pillLanded", base)),
	},
	{ id: PULL, title: messages.message("pillPull", 0), icon: CallSplitIcon, use: usePull },
];
