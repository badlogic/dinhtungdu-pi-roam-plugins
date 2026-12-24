// What the page reads of a session's worker: the replies suggested after a conversation's latest answer.
import { arr, int, nullable, obj, Session, SessionId, type Static, str } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { repliesPlugin } from "./plugin.ts";

/** One suggested reply: the pill's words, and the whole message a press writes. */
export const Reply = obj({ label: str(), message: str() });
export type Reply = Static<typeof Reply>;

/** The replies to one answer (`answer`: its entry's id). */
export const Suggested = obj({ answer: int(), replies: arr(Reply) });
export type Suggested = Static<typeof Suggested>;

/** A conversation's suggested replies: `null` while the agent works, and when there are none. For people with Send. */
export const Replies = repliesPlugin.remote("replies", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { suggested: nullable(Suggested) },
	methods: {},
	ticks: { send: { gives: ["suggested"] } },
});
