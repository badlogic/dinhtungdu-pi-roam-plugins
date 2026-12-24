// What the page asks a session's worker: which of the things it shows is the best to press now.
import {
	arr,
	int,
	lit,
	method,
	nullable,
	obj,
	Session,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { nextPlugin } from "./plugin.ts";

/** Something a person can press, as the page shows it: its words, and what it stands in ("Suggested replies"). */
export const Action = obj({ label: str({ min: 1, max: 160 }), place: nullable(str({ max: 80 })) });
export type Action = Static<typeof Action>;

/** How many the page offers at most. */
export const ACTIONS_MAX = 30;

/** `working`: the agent is, so nothing is next yet; else the place of the best one in the list, if one stands out. */
export const Picked = union([obj({ kind: lit("working") }), obj({ kind: lit("picked"), at: nullable(int()) })]);

export const Next = nextPlugin.remote("next", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {},
	methods: { pick: method(obj({ actions: arr(Action, { min: 1, max: ACTIONS_MAX }) }), Picked) },
	ticks: { send: { gives: ["pick"] } },
});
