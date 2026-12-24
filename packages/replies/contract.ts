// What the page reads of a session's worker: the replies suggested after a conversation's latest answer,
// and the words of that answer that matter most.
import { arr, int, nullable, obj, Session, SessionId, type Static, str } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { repliesPlugin } from "./plugin.ts";

/**
 * What is suggested on one answer (`answer`: its entry's id): the replies, each a whole message, the best next
 * step first; the words of the answer to mark (`key`, as its Markdown has them).
 */
export const Suggested = obj({ answer: int(), replies: arr(str()), key: nullable(str()) });
export type Suggested = Static<typeof Suggested>;

/** A conversation's suggested replies: `null` while the agent works, and when there are none. For people with Send. */
export const Replies = repliesPlugin.remote("replies", {
	version: 3,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { suggested: nullable(Suggested) },
	methods: {},
	ticks: { send: { gives: ["suggested"] } },
});
