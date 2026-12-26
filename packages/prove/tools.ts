// The tools of others that say where the work is, by the names agents call them. `test/prove.test.ts` holds them to their owners'.
import { agentTool } from "@earendil-works/pi-roam/v1";

/** Pi's own: a new subagent. */
export const SPAWN = "pi__subagents__tools__spawn";
/** A copy of the name of `finish` in packages/tasks/worker.ts: a piece of a project's work is done with it, and landed at once. */
export const FINISH = agentTool("tung.tasks.list", "finish");
