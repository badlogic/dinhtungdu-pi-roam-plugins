// What Home shows of other plugins: rows, each something a person has there, in words of Home's own. Whoever has some
// contributes a source of them; Home alone says where a row stands, how it looks and which of them fit. Other plugins
// have a copy of this (README, "For other plugins"); while this one is off, nobody reads what they give.
import { componentOf } from "@earendil-works/pi-roam/v1/web";
import type { ComponentType } from "react";

export type HomeRow = {
	/** Its own among its source's. */
	readonly id: string;
	readonly name: string;
	/** One quiet line under the name: what it asks, what it is at, what is to be done. None where its session says it. */
	readonly line?: string;
	/**
	 * `needs`: it goes on only once the person did something; `now`: it is at work; `next`: it comes up today; `last`: none
	 * of these, and it stands among what was last touched.
	 */
	readonly when: "needs" | "now" | "next" | "last";
	/** Since when it is so, or for `next` when it comes (epoch ms); one that is past is simply to be done. */
	readonly at: number;
	/** Its app's icon, or its kind's. */
	readonly Icon: ComponentType;
	/** Where a press goes: an address, as `useLinks().href` gives it. */
	readonly href: string;
	/** The session it is about. That has no row of its own beside it, and what it asks or does shows on this one. */
	readonly session?: string;
	/** More sessions it stands for: none has a row of its own, and a question of theirs shows on this one. */
	readonly holds?: readonly string[];
};

/**
 * A source of rows: it draws nothing, and tells Home its rows, at first and at each change, `[]` where there are none.
 * Home waits a moment for every source, so that its list comes whole.
 */
export type HomeSource = ComponentType<{ readonly onRows: (rows: readonly HomeRow[]) => void }>;

/** What the names of all sources begin with, among the components plugins offer each other. */
export const HOME_ROWS = "tung.studio.home-rows.";

/**
 * `source` as the web facet of plugin `whose` contributes it, to Pi's own `Components`: a registry of ours would be
 * missing, and the page would say so, wherever this plugin isn't there.
 */
export const homeRows = (whose: string, source: HomeSource): ReturnType<typeof componentOf> =>
	componentOf({ name: `${HOME_ROWS}${whose}` }, source);
