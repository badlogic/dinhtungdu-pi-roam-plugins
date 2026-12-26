// What Limits writes into a conversation.
import { limitsPlugin } from "./plugin.ts";

/** Where a run was given up: only shown. */
export const GaveUpEntry = limitsPlugin.entry<{ minutes: number }>("gave-up");
