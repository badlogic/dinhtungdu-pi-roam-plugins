// How much of a turn a chat shows, which a person sets in Pi for all chats alike.
import { oneOf, plugin } from "@earendil-works/pi-roam/v1";

/**
 * Pi's own setting, as its transcript declares it (`plugins/transcript/detail.ts`), which exports it to no plugin: a
 * copy, held to it by `test/copies.test.ts`.
 */
export const DetailLevel = plugin("pi.transcript").preference<1 | 2 | 3 | 4>("detail", {
	version: 1,
	schema: oneOf(1, 2, 3, 4),
	default: 2,
});
