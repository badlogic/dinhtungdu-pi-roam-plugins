// What other plugins may say about how long commands run (`tung.limits`): a rule for the session they know something
// about, on its worker. The shortest of all rules holds. With this plugin off, a rule changes nothing.
import type { Context } from "@earendil-works/pi-roam/v1";
import { limitsPlugin } from "./plugin.ts";
import type { Limit } from "./rules.ts";

/** What holds in this session, asked before each command; `undefined`: nothing to say. */
export type Rule = (context: Context) => Promise<Limit | undefined>;

export const Rules = limitsPlugin.registry<Rule, readonly Rule[]>("rules", { version: 1 });

/** Hears that a session's run was given up, as its model didn't answer twice: before it ends. For who looks after it. */
export type GaveUp = (why: string) => void;

export const GivenUp = limitsPlugin.registry<GaveUp, readonly GaveUp[]>("given-up", { version: 1 });

/** In the conversation, where a run was given up: only shown. */
export const GaveUpEntry = limitsPlugin.entry<{ minutes: number }>("gave-up");
