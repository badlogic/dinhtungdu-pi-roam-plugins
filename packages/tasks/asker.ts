// What the server asks of the session that has a decision's card: to take its request out of the Inbox once it was
// answered in words or no longer matters, as Pi lets only the session that raised one do, and where a card stands.
import { type Ctx, int, method, obj, type PiRoamPrincipal, Session, SessionId, str } from "@earendil-works/pi-roam/v1";
import { tasksPlugin } from "./plugin.ts";

/** Served by a session's own worker, for the server alone (`asker.worker.ts`). */
export const Asker = tasksPlugin.remote("asker", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {},
	methods: {
		withdraw: method(obj({ request: str() })),
		/** The entry with the card of `request`, or of what piece `task` asked `at`; `0`: none lately. */
		find: method(obj({ request: str(), task: int(), at: int() }), int()),
	},
});

export const askerOf = (session: string, ctx: Ctx<PiRoamPrincipal>) =>
	ctx.get(Asker, { session: session as SessionId });
