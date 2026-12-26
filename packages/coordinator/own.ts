// What a thread's worker answers the server (`ThreadMessages`): what was said in the thread, read off the session's own
// history when the coordinator asks to read it.

import { method, obj, Session, SessionId } from "@earendil-works/pi-roam/v1";
import { EntryText, MessagesFrom, TextFrom, ThreadWords } from "./contract.ts";
import { coordinatorPlugin } from "./plugin.ts";

/** A session's messages for the coordinator's server code, served on the session's worker for the server alone. */
export const ThreadMessages = coordinatorPlugin.remote("thread-messages", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	methods: {
		/** What was said after an entry, the oldest first. */
		since: method(obj(MessagesFrom), ThreadWords),
		/** One message whole. */
		text: method(obj(TextFrom), EntryText),
	},
});
