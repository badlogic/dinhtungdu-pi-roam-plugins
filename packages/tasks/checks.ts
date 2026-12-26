// A copy of `tung.checks`'s contract in packages/checks/contract.server.ts: what it lets other plugins' server code ask, about a
// project's own checks and about the proof that a session's work is true. A copy, since a
// plugin's build takes nothing from a folder beside it. `test/copies.test.ts` holds the two to each other.
import {
	arr,
	bool,
	type Ctx,
	int,
	method,
	nullable,
	obj,
	oneOf,
	opt,
	type PiRoamPrincipal,
	plugin,
	SessionId,
	type Static,
	sessionOf,
	str,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { ServerRuntime } from "@earendil-works/pi-roam/v1/server";

const ofSession = obj({ session: SessionId });
const Result = obj({
	command: str(),
	state: oneOf("waiting", "running", "passed", "failed"),
	exit: nullable(int()),
	output: str(),
	took: int(),
});

const CHECKS = "tung.checks";
export const Checks = plugin(CHECKS).local("checks", {
	version: 1,
	params: {},
	members: {
		standing: method(ofSession, obj({ standing: oneOf("none", "unknown", "passed", "failed", "stale", "running") })),
		run: method(
			ofSession,
			obj({ state: oneOf("none", "passed", "failed", "stale", "stopped"), results: arr(Result) }),
		),
	},
});

const Points = arr(str({ min: 1, max: 300 }), { max: 12 });
const PointStanding = oneOf("untried", "proven", "failed", "unchecked", "stale");
const Brief = { id: int(), text: str(), standing: PointStanding, note: str() };
const SEEN = {
	saw: str(),
	held: bool(),
	picture: nullable(obj({ path: str(), width: int(), height: int() })),
	film: str(),
	read: str(),
};
const Seen = obj(SEEN);
export type Seen = Static<typeof Seen>;
const Step = obj({ did: str(), ...SEEN, before: nullable(Seen) });
const PointSeen = obj({ ...Brief, machine: str(), steps: arr(Step) });
export type PointSeen = Static<typeof PointSeen>;

export const Proof = plugin(CHECKS).local("proof", {
	version: 1,
	params: {},
	members: {
		say: method(obj({ session: SessionId, points: Points })),
		points: method(ofSession, obj({ points: arr(obj(Brief)), trying: bool() })),
		prove: method(obj({ session: SessionId, by: opt(SessionId) })),
		on: method(ofSession, obj({ on: bool() })),
		finished: method(ofSession, obj({ proves: bool() })),
		settled: method(ofSession, obj({ points: arr(PointSeen) })),
		stop: method(ofSession),
	},
});

const WORDS = {
	none: "none are set for this project",
	unknown: "never ran on it",
	passed: "passed for the files as they are",
	failed: "failed",
	stale: "ran before something changed since",
	running: "are running",
} as const;

/** Whether the plugin is on. Asked of Pi first, as one that isn't there would be waited for. */
export const isThere = ({ plugins }: Pick<ServerRuntime, "plugins">): boolean =>
	plugins
		.rows()
		.all.some(
			({ manifest, verdict, switch: turned }) =>
				manifest?.name === CHECKS &&
				verdict.kind === "chosen" &&
				(turned?.kind === "required" || turned?.on === true),
		);

/** How the project's checks stand in `session`, in words; `""` where the plugin isn't on. */
export async function checksOf(
	session: WorkspaceId,
	runtime: Pick<ServerRuntime, "plugins">,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<string> {
	if (!isThere(runtime)) return "";
	return WORDS[(await (await ctx.get(Checks, {})).standing({ session: sessionOf(session) }, ctx)).standing];
}
