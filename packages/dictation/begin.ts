// What Dictation offers other plugins' pages: to begin one, in the message box of a conversation.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";

export type BeginProps = {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	/**
	 * Draws the button. `begin` is called in the press itself, as a browser may give the microphone only there: `quote`,
	 * Markdown that ends in a blank line, goes into the message after all that is there, and it listens. What is said
	 * comes under it; dropped, the quote goes too. A recording under way there goes on, with the quote.
	 */
	readonly children: (begin: (quote: string) => void) => ReactNode;
};

/** Draws nothing where nobody can dictate. A plugin names it by a copy of this line; without Dictation it is nothing as well. */
export const BeginDictation = plugin("tung.dictation").component<BeginProps>("begin");
