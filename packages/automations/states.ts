// How one stands, in the reader's words: when it runs next, how the last run went, and which session shows it. The row
// and its sheet say the same.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { State } from "./contract.ts";
import { messages } from "./messages.ts";
import { ownZone, useMoments } from "./moments.ts";
import { runsToday } from "./rules.ts";
import { MINUTE, tomorrow } from "./when.ts";

export type Stands = "running" | "waiting" | "paused" | "over";
export const standing = ({ running, on, due }: State): Stands =>
	running !== null ? "running" : !on ? "paused" : due === null ? "over" : "waiting";

/** The session of the run under way, or of the last one. */
export const sessionIn = ({ running, last }: State) => (running === null ? last?.session : running.session) ?? null;

/** How long a run that failed is worth a word where no other comes after it (ms). */
const WORTH = 24 * 60 * MINUTE;

/**
 * Whether the person should know of it wherever they begin: `failed`, its last run, until one goes well or it is paused;
 * `running`, but for a quiet one, which says something itself when there is something to say.
 */
export function homeStands(state: State, now: number): "failed" | "running" | undefined {
	const { running, last, on, due, quiet } = state;
	if (running !== null) return quiet ? undefined : "running";
	if (last?.how !== "failed" || !on) return undefined;
	return due !== null || now - last.at < WORTH ? "failed" : undefined;
}

/** The one of `all` that runs next by the clock before the reader's day is over. */
export function nextToday<One extends { readonly state: State }>(all: readonly One[], now: number): One | undefined {
	const over = tomorrow(ownZone(), now);
	return all
		.filter(
			({ state }) =>
				standing(state) === "waiting" &&
				state.when.kind !== "every" &&
				state.due !== null &&
				state.due < over &&
				homeStands(state, now) === undefined,
		)
		.sort((a, b) => (a.state.due ?? 0) - (b.state.due ?? 0))[0];
}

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
