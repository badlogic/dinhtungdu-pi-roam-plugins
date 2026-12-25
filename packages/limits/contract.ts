// What other plugins may say about how long commands run (`tung.limits`): a rule for the session they know something
// about, on its worker. The shortest of all rules holds. With this plugin off, a rule changes nothing.
import type { Context } from "@earendil-works/pi-roam/v1";
import { limitsPlugin } from "./plugin.ts";
import type { Limit } from "./rules.ts";

/** What holds in this session, asked before each command; `undefined`: nothing to say. */
export type Rule = (context: Context) => Promise<Limit | undefined>;

export const Rules = limitsPlugin.registry<Rule, readonly Rule[]>("rules", { version: 1 });
