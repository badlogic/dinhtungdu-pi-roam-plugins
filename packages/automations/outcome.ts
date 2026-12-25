// How one run went, asked of the worker of the session it was sent to (`outcome.worker.ts`): of that run's own message,
// so another run or a person at the same time is never taken for it. And the line there of a quiet one that failed.
import {
	type Ctx,
	method,
	obj,
	oneOf,
	type PiRoamPrincipal,
	Session,
	SessionId,
	type Static,
	sessionOf,
	str,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { automationsPlugin } from "./plugin.ts";

/**
 * `on`: it waits or is worked on. `done`: answered, or ended by its agent without a word. `silent`: over with neither.
 * `gone`: the session's conversation has no such message any more. `why` is what went wrong where it `failed`.
 */
const Went = obj({ went: oneOf("on", "done", "silent", "failed", "stopped", "gone"), why: str() });
export type Went = Static<typeof Went>;

/** Served by a session's own worker, for the server alone. */
export const Outcome = automationsPlugin.remote("outcome", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {},
	methods: {
		of: method(obj({ run: str() }), Went),
		/** Writes in the chat that it failed, once, where it is a quiet one: nothing else of it is seen there. */
		failed: method(obj({ run: str(), why: str() })),
	},
});

export const wentIn = async (session: WorkspaceId, run: string, ctx: Ctx<PiRoamPrincipal>): Promise<Went> =>
	(await ctx.get(Outcome, { session: sessionOf(session) })).of({ run }, ctx);

export const sayFailed = async (session: WorkspaceId, run: string, why: string, ctx: Ctx<PiRoamPrincipal>) =>
	(await ctx.get(Outcome, { session: sessionOf(session) })).failed({ run, why }, ctx);
