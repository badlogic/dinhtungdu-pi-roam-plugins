// What a session keeps: each conversation's latest suggestions, and which answer's own next steps they were.
import {
	type FacetHost,
	int,
	keyed,
	method,
	nullable,
	obj,
	opt,
	type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { Suggested } from "./contract.ts";
import { repliesPlugin } from "./plugin.ts";

const Kept = obj({ suggested: nullable(Suggested), stepsOf: nullable(int()) });

export const KeptReplies = repliesPlugin.document("kept", {
	schema: Kept,
	version: 4,
	// Version 1 held the replies alone, version 2 also whether to point at the first (`point`), version 3 no `stepsOf`: an
	// answer's own steps came without words to mark.
	migrate: (old) => {
		const { suggested } = old as { suggested: (Pick<Suggested, "answer" | "replies"> & Partial<Suggested>) | null };
		const key = suggested?.key ?? null;
		return {
			suggested: suggested && { answer: suggested.answer, replies: suggested.replies, key },
			stepsOf: suggested && key === null ? suggested.answer : null,
		};
	},
	keyed: true,
	persist: true,
	initial: () => ({ suggested: null, stepsOf: null }),
	// A small value written whole: only the latest is kept.
	checkpointWhen: () => true,
});

/** Each conversation's replies and their one write. This plugin's only: it checks no caller. */
export const Store = repliesPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		kept: keyed(Kept),
		/** `stepsOf` stays as it was where it is left out. */
		put: method(obj({ conversation: ConversationKey, suggested: nullable(Suggested), stepsOf: opt(int()) })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Store, (_params, self) => {
		const kept = self.document(KeptReplies);
		return {
			kept,
			put: ({ conversation, suggested, stepsOf }, ctx) =>
				self.tx(async (tx) => {
					const now = await tx.draft(kept, conversation);
					now.suggested = suggested;
					if (stepsOf !== undefined) now.stepsOf = stepsOf;
					return null;
				}, ctx),
		};
	});
}
