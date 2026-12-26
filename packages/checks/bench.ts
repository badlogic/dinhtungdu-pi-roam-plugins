// What the server asks of a session's own worker so that its work is proven: to judge a change by a cheap model, to begin the
// agent that proves it, a conversation of its own in the same session, and to write the line of how it went.
import {
	arr,
	bool,
	type Ctx,
	method,
	nullable,
	obj,
	type PiRoamPrincipal,
	Session,
	SessionId,
	type Static,
	str,
	unknown,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { checksPlugin } from "./plugin.ts";

/** What a look at a change came to. */
export const Judged = obj({
	/** The work asked for is finished, by what its agent answered last. */
	done: bool(),
	/** The change is one that somebody can see, press, run or call. */
	seen: bool(),
	/** What should be true, in a person's words. `mends`: something that was wrong before. */
	points: arr(obj({ text: str(), mends: bool() })),
});
export type Judged = Static<typeof Judged>;

/** Served by a session's own worker, for the server alone (`bench.worker.ts`). */
export const Bench = checksPlugin.remote("bench", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {},
	methods: {
		/** `points`: those said already. `null`: no model can be asked. */
		judge: method(obj({ files: arr(str()), patch: str(), points: arr(str()) }), nullable(Judged)),
		/** What people, and whoever gave it the work, asked for in this session, the newest last. */
		asked: method(obj({}), obj({ text: str() })),
		/** Makes the conversation of an agent; it is an agent's once the session knows it by its name. */
		open: method(obj({}), obj({ conversation: ConversationKey })),
		/** Tells it something, once it is known by `name`. The same `id` again says nothing. */
		tell: method(obj({ conversation: ConversationKey, name: str(), id: str({ max: 200 }), text: str() })),
		/** It is through: what it cost counts for the main conversation from here on. */
		close: method(obj({ conversation: ConversationKey })),
		/** `data`: a `Tried`, as a line that wakes nobody. The same `id` again writes nothing. */
		write: method(obj({ id: str({ max: 200 }), data: unknown() })),
	},
});

export const benchOf = (session: SessionId, ctx: Ctx<PiRoamPrincipal>) => ctx.get(Bench, { session });
