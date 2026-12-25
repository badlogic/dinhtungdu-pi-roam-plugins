// What a pill over the message box can do of this plugin's, for `tung.replies`: the page's half. The server's says when it
// fits (`pills.server.ts`).
import { plugin } from "@earendil-works/pi-roam/v1";
import { Vcs } from "@earendil-works/pi-roam/v1/vcs";
import { plugin as onPage, StepsIcon, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { useAsked } from "./asked.ts";
import { messages } from "./messages.ts";
import type { PillAction } from "./pills.web.ts";
import { TOUR_PILL } from "./plugin.ts";
import { changeAt } from "./read.ts";

export const TourPaneToken = onPage("tung.tour").sidePart<number | undefined>("pane");

const NO_READ = [] as const;
/** From how many files on a change is easier with a tour. */
const MANY = 5;

export const PILLS: readonly PillAction[] = [
	{
		id: TOUR_PILL,
		title: messages.message("pill"),
		icon: StepsIcon,
		// It only opens: making one asks the model, which the pane has a button for.
		use: ({ session, conversation }) => {
			const side = useSessionSide();
			const where = useConversationLocation(session, conversation);
			const at = where.kind === "ready" ? where.chosen : null;
			const reviewed = useHeld(Vcs, { session }, NO_READ);
			const review = reviewed.kind === "ready" ? reviewed.held.plain : undefined;
			const change = useAsked(
				review === undefined || at === null ? undefined : `${at.machine} ${at.folder}`,
				(context) => changeAt(review!, at!, context),
			);
			if (side === undefined || (where.kind === "ready" && at === null)) return undefined;
			if (where.kind === "loading" || reviewed.kind === "loading") return "wait";
			if (review === undefined || change.kind === "failed") return undefined;
			if (change.kind === "loading") return "wait";
			const count = change.value?.entries.reduce((all, one) => all + one.count, 0) ?? 0;
			return count >= MANY ? { run: async () => void side.open(TourPaneToken, undefined) } : undefined;
		},
	},
];
