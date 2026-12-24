// The texts people read.
import { selectionPlugin } from "./plugin.ts";

export const messages = selectionPlugin.messages({
	en: {
		menu: "Selected text",
		quote: "Quote in message",
		newSession: "Discuss in new session",
		copy: "Copy",
		copyText: "Copy as plain text",
		copyLink: "Copy link to message",
		copied: "Copied",
		copyFailed: "Couldn't copy",
		/** Before the session's name, then the quote. */
		from: "From ",
	},
});
