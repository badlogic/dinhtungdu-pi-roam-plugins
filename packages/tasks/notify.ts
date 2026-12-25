// What this plugin tells `tung.notify` of what it writes to sessions: whether the person waits for what the agent answers
// to it. They do for what a project's conversation says of its pieces, not for its wake-ups, nor for what a piece's own
// session answers, of which the conversation is told. With that plugin off nothing reads it.
//
// A copy of `Origins` in packages/notify/contract.worker.ts, as a plugin's build takes nothing from a folder beside it.
// `test/copies.test.ts` holds the two to each other.
import { plugin } from "@earendil-works/pi-roam/v1";
import { DecidedEntry, GivenEntry, type News, NewsEntry, ToldEntry, WokeEntry } from "./contract.ts";

export type Origin = { readonly waits: boolean; readonly asks: boolean; readonly fails: boolean };
export type Origins = readonly { readonly kind: string; of(data: unknown): Origin }[];
export const Origins = plugin("tung.notify").registry<Origins, Origins>("origins", { version: 1 });

/** A piece's session was told something: the project's conversation hears what comes of it, a failure too. */
const PIECE: Origin = { waits: false, asks: false, fails: false };
/** The conversation itself is at work: nobody but Notify tells that it failed. */
const ITSELF: Origin = { waits: false, asks: false, fails: true };

export const ORIGINS: Origins = [
	...[GivenEntry, ToldEntry, DecidedEntry].map(({ kind }) => ({ kind, of: () => PIECE })),
	{ kind: WokeEntry.kind, of: () => ITSELF },
	{
		kind: NewsEntry.kind,
		of: (data) => {
			const { lines } = data as News;
			// What a piece asks by a request of Pi's own is told by that request.
			if (lines.length > 0 && lines.every(({ what }) => what === "asks")) return ITSELF;
			return { waits: true, asks: lines.some(({ what }) => what !== "done"), fails: true };
		},
	},
];
