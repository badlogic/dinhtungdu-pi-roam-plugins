// What Notify takes from other plugins on a session's worker: what an answer means for the person that followed something a
// plugin wrote to the session. Each says it for the entry kinds it writes and is named nowhere here; with this plugin off
// nothing reads it.
import { notifyPlugin } from "./plugin.ts";

export type Origin = {
	/** The person waits for the answer: they are told of it. */
	readonly waits: boolean;
	/** What it answers has a question for the person: it is told as something that needs them, not as something done. */
	readonly asks: boolean;
	/** Nobody else tells the person when the session fails over it. */
	readonly fails: boolean;
};

/** By the kind of an input's entry; `of` reads the entry's data. Pure and quick. */
export type Origins = readonly { readonly kind: string; of(data: unknown): Origin }[];
export const Origins = notifyPlugin.registry<Origins, Origins>("origins", { version: 1 });

/** An input of a plugin that says nothing of it: nobody waits for the answer, and a failure is told. */
export const UNSAID: Origin = { waits: false, asks: false, fails: true };
