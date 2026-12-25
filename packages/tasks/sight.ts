// How a session's agent is getting on, asked of its own worker (`sight.worker.ts`): what the page sees of it live, for
// the server, which decides by it.
import {
	arr,
	bool,
	type Ctx,
	int,
	method,
	num,
	obj,
	type PiRoamPrincipal,
	reportError,
	Session,
	SessionId,
	type Static,
	sessionOf,
	str,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { tasksPlugin } from "./plugin.ts";

export const Seeing = obj({
	/** Whether a run is under way, and how many messages it has yet to read. */
	working: bool(),
	waiting: int(),
	/** The newest thing in its conversation (epoch ms), and what its agent did or said there. */
	at: int(),
	doing: str(),
	/** The last answer that ended a run of its. */
	answer: str(),
	/** Dollars at list price, its subagents among it. */
	cost: num(),
	/** Pi's own requests it made that nobody settled. */
	requests: arr(obj({ request: str(), type: str() })),
	/** When a person last wrote here (epoch ms, `0`: not lately), and whether that is what it is at now. */
	person: int(),
	asked: bool(),
	/** The last it was told came from a person, in its own session. */
	talks: bool(),
});
export type Seeing = Static<typeof Seeing>;

/** Served by a session's own worker, for the server alone. */
export const Sight = tasksPlugin.remote("sight", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {},
	/** `person`: also when one last wrote, however far back; else `person` and `asked` say nothing. */
	methods: { look: method(obj({ person: bool() }), Seeing) },
});

/** How long a session may take to say how it is getting on (ms): it is asked again soon. */
const WITHIN = 10_000;

/** How `session` is getting on; `undefined` when it can't say. */
export async function seen(
	session: WorkspaceId,
	ctx: Ctx<PiRoamPrincipal>,
	person = false,
): Promise<Seeing | undefined> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await Promise.race([
			ctx.get(Sight, { session: sessionOf(session) }).then((sight) => sight.look({ person }, ctx)),
			new Promise<undefined>((resolve) => {
				timer = setTimeout(() => resolve(undefined), WITHIN);
			}),
		]);
	} catch (error) {
		reportError(`tasks: looking at ${session}`, error);
		return undefined;
	} finally {
		clearTimeout(timer);
	}
}
