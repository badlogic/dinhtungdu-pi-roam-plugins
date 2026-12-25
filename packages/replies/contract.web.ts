// What Replies takes from other plugins' pages: how a pill's action looks and what a press on it does. Its other half, in
// `contract.server.ts`, says when it fits.
import type { Context, MessageData, SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { ComponentType } from "react";
import { repliesPlugin } from "./plugin.ts";

export type Where = { readonly session: SessionId; readonly conversation: ConversationKey };
export type Run = (context: Context) => Promise<unknown>;

/** What is said once it is done, for a moment: a word or two, and the way back where there is one. */
export type Done = {
	readonly said: MessageData;
	/** A hook: takes it back as the person; `undefined` while that can't be done. Kept while the words show. */
	readonly useUndo?: () => Run | undefined;
};

export type PillAction = {
	/** The id of its `SessionAction`. */
	readonly id: string;
	/** One to three words, a verb first. */
	readonly title: MessageData;
	readonly icon: ComponentType;
	/**
	 * A hook: what a press does, as the person and with their rights; `undefined`: they can't, and nothing shows. Answers
	 * what to say of it (`Done`), or nothing for what only opens something.
	 */
	readonly use: (where: Where) => ((context: Context) => Promise<Done | undefined>) | undefined;
};
export const PillActions = repliesPlugin.registry<readonly PillAction[], ReadonlyMap<string, PillAction>>(
	"pill-actions",
	{ version: 1 },
);
