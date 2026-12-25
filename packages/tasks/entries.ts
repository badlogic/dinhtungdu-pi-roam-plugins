// What transcripts keep of a project's work: the entries put there by this plugin, each with what its line draws.
import { tasksPlugin } from "./plugin.ts";

/** A piece's first message, as its transcript shows it: the words of the piece, without what every session is told. */
export type Given = { readonly title: string; readonly brief: string };

export const GivenEntry = tasksPlugin.entry<Given>("given");

/**
 * What was done with the project's sessions, as a line in its conversation: by the conversation for the person, or, with
 * `finished`, by the project itself once their work was done. `parent`: where a session is; `was`: its name before.
 */
export type Did = {
	readonly did: "archived" | "restored" | "renamed" | "stopped" | "told";
	readonly finished: boolean;
	readonly sessions: {
		readonly session: string;
		readonly parent: string;
		readonly name: string;
		readonly was: string;
	}[];
};

export const DidEntry = tasksPlugin.entry<Did>("did");

/** What the conversation hears of its pieces, as its transcript shows it. */
export type News = {
	/** The project's work, for what its lines show live; not in news of before. */
	readonly list?: string;
	readonly lines: {
		readonly title: string;
		readonly what: "done" | "needs" | "failed" | "asks";
		readonly session?: string;
		/** Since when it waits on the person so: what it says later is news of its own. */
		readonly at?: number;
		/** The piece's number, and the request of Pi's own that waits in its session. */
		readonly task?: number;
		readonly request?: string;
	}[];
};

export const NewsEntry = tasksPlugin.entry<News>("news");

/** The conversation's own wake-up, as its transcript shows it: why it was set, when it came, and how late (ms). */
export type Woke = { readonly why: string; readonly at: number; readonly late: number };

export const WokeEntry = tasksPlugin.entry<Woke>("woke");

/** What the project's conversation said to a piece's session, as its transcript has it. */
export type ToldTo = { readonly text: string };

export const ToldEntry = tasksPlugin.entry<ToldTo>("told");

/** An answer on its way to who asked. Its card shows it, so the message itself takes no room. */
export type Decided = { readonly decision: number; readonly question: string; readonly answer: string };

export const DecidedEntry = tasksPlugin.entry<Decided>("decided");
