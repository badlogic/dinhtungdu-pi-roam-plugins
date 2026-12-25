// What the page asks a session's worker for: the tour kept of a conversation's change, making one, and what changed
// since it was made. The change itself the page reads from Pi's own review (`Vcs`), as the person looking at it.
import {
	arr,
	bool,
	int,
	method,
	nullable,
	obj,
	oneOf,
	Session,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { tourPlugin } from "./plugin.ts";

/** One step: what it is about, what changed there and why, and its files, by the paths `read.ts` gives them. */
export const Step = obj({
	title: str(),
	text: str(),
	files: arr(str()),
	/** The last step, of what the model left out: the page names it. */
	rest: bool(),
});
export type Step = Static<typeof Step>;

export const Tour = obj({
	/** The repository it is of. */
	root: str(),
	/** When its files were read (epoch ms). */
	at: int(),
	steps: arr(Step),
});
export type Tour = Static<typeof Tour>;

/** Why no tour came of it: nothing changed, no model to ask, an answer without steps, or something else. */
export const Problem = obj({ kind: oneOf("noChange", "noModel", "noSteps", "failed"), why: str() });
export type Problem = Static<typeof Problem>;

export const Now = obj({
	tour: nullable(Tour),
	/** Since when one is being made (epoch ms). */
	making: nullable(int()),
	problem: nullable(Problem),
});
export type Now = Static<typeof Now>;

/** Making takes no longer: past it, a press begins anew. */
export const MAKING_MAX = 6 * 60_000;

/** The tour of the change a conversation works on. Whoever may write to the agent may have one made. */
export const TourHere = tourPlugin.remote("tour", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { now: Now },
	methods: {
		/** Has the session's own model make one; it goes on when nobody looks. */
		make: method(obj({})),
		/** The files that are not as the tour read them, new and gone ones too. */
		since: method(obj({}), arr(str())),
	},
	ticks: { read: { gives: ["now", "since"] }, send: { gives: ["make"] } },
});
