// What a session keeps: each conversation's latest suggestions.
import { type FacetHost, keyed, method, nullable, obj, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { Suggested } from "./contract.ts";
import { repliesPlugin } from "./plugin.ts";

const Kept = obj({ suggested: nullable(Suggested) });

export const KeptReplies = repliesPlugin.document("kept", {
	schema: Kept,
	version: 3,
	// Version 1 held the replies alone, version 2 also whether to point at the first (`point`).
	migrate: (old) => {
		const { suggested } = old as { suggested: (Pick<Suggested, "answer" | "replies"> & Partial<Suggested>) | null };
		return {
			suggested: suggested && { answer: suggested.answer, replies: suggested.replies, key: suggested.key ?? null },
		};
	},
	keyed: true,
	persist: true,
	initial: () => ({ suggested: null }),
	// A small value written whole: only the latest is kept.
	checkpointWhen: () => true,
});

/** Each conversation's replies and their one write. This plugin's only: it checks no caller. */
export const Store = repliesPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		kept: keyed(Kept),
		put: method(obj({ conversation: ConversationKey, suggested: nullable(Suggested) })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Store, (_params, self) => {
		const kept = self.document(KeptReplies);
		return {
			kept,
			put: ({ conversation, suggested }, ctx) =>
				self.tx(async (tx) => {
					(await tx.draft(kept, conversation)).suggested = suggested;
					return null;
				}, ctx),
		};
	});
}
