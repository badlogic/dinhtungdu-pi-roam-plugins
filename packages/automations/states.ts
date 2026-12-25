// How one stands, in the reader's words: when it runs next, how the last run went, and which session shows it. The row
// and its sheet say the same.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { State } from "./contract.ts";
import { messages } from "./messages.ts";
import { ownZone, useMoments } from "./moments.ts";
import { runsToday } from "./rules.ts";
import { tomorrow } from "./when.ts";

export type Stands = "running" | "waiting" | "paused" | "over";
export const standing = ({ running, on, due }: State): Stands =>
	running !== null ? "running" : !on ? "paused" : due === null ? "over" : "waiting";

/** The session of the run under way, or of the last one. */
export const sessionIn = ({ running, last }: State) => (running === null ? last?.session : running.session) ?? null;

/** When it runs next, or why it doesn't. */
export function useNext(): (state: State, now: number) => string {
	const { t } = useMessages(messages);
	const moments = useMoments();
	return (state, now) => {
		const { running, due, limit, zone } = state;
		const stands = standing(state);
		if (stands === "running") return t(running?.session === null ? "starting" : "working");
		if (stands === "paused") return t("paused");
		if (due === null) return t("over");
		// Past its limit it waits for the next day, whenever it would be due.
		if (runsToday(state, now) >= limit && due < tomorrow(zone, now)) return t("limited", limit);
		return due <= now ? t("soon") : t("next", moments.at(ownZone(), due));
	};
}
