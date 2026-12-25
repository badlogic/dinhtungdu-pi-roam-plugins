// When the project's conversation may end a turn without a word (`hush.ts`): where nothing it was told since came from a
// person. What they write is answered, also when news of the pieces came after it, and so is a message nobody signed.
import { inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { hushOf } from "./hush.ts";
import { tasksPlugin } from "./plugin.ts";

export const hush = hushOf(tasksPlugin);

/** Who writes to it by themselves, with no person there: the project and other plugins, sessions' agents, subagents. */
const BY_ITSELF: ReadonlySet<string | undefined> = new Set(["plugin", "agent", "subagent"]);

export const noPersons = (messages: readonly { readonly kind: string; readonly data?: unknown }[]): true | undefined =>
	messages.length > 0 && messages.every((entry) => BY_ITSELF.has(inputAuthor(entry)?.kind)) ? true : undefined;
