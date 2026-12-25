// What `tung.limits` lets other plugins say about how long commands run, as its `contract.ts` declares it: a copy, since
// a plugin's build takes nothing from a folder beside it. `test/copies.test.ts` holds the two to each other.
import { type Context, plugin } from "@earendil-works/pi-roam/v1";

/** In seconds: what a command gets that names no limit, and the most it may ask for. */
type Limit = { readonly usual: number; readonly most: number };

export const LimitRules = plugin("tung.limits").registry<
	(context: Context) => Promise<Limit | undefined>,
	readonly unknown[]
>("rules", { version: 1 });

/** Hears that a run is ended as its model didn't answer: `again`, it goes on by itself; else it was given up. */
export const Silences = plugin("tung.limits").registry<
	(ended: { readonly why: string; readonly again: boolean }) => void,
	readonly unknown[]
>("silences", { version: 1 });

/** For a piece's own session: nobody sits beside it to see that a command hangs. */
export const OF_PIECES: Limit = { usual: 5 * 60, most: 15 * 60 };
