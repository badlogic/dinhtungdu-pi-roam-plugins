// What a person may do with the messages of theirs that wait until the agent is done, asked of the session's worker. That
// they wait, for how long, and taking one back are Pi's (`AgentConversation`): this is what Pi has no call for.
import { arr, int, method, obj, oneOf, Session, SessionId, type Static } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import { studioPlugin } from "./plugin.ts";

/** A waiting message, by the id Pi's inbox has for it. */
const Item = int({ min: 1 });

/** `gone`: it waits no more, as the agent took it or it was taken back, and nothing was changed or sent. */
export const Outcome = oneOf("done", "gone");
export type Outcome = Static<typeof Outcome>;

/** One conversation's messages that wait. Everything is for their own sender alone: another's is as good as gone. */
export const Waiting = studioPlugin.remote("waiting", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {},
	methods: {
		/** Has the message say `parts`, in its place. */
		change: method(obj({ item: Item, parts: arr(SendPart, { min: 1, max: 1_000 }) }), Outcome),
		/** Puts the messages into this order. One that is gone is passed over, one not named stays where it is. */
		order: method(obj({ items: arr(Item, { max: 1_000 }) })),
		/** Gives the message to the agent in the middle of its work, as a tap on Send would have. */
		now: method(obj({ item: Item }), Outcome),
		/** Has the agent, which stopped before it came to them, go on with what waits. */
		goOn: method(),
	},
	ticks: { send: { gives: ["change", "order", "now", "goOn"] } },
});
