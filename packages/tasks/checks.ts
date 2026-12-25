// A copy of `tung.checks`'s contract in packages/checks/contract.server.ts: what it lets other plugins' server code ask. A copy, since a
// plugin's build takes nothing from a folder beside it. `test/copies.test.ts` holds the two to each other.
import {
	arr,
	type Ctx,
	int,
	method,
	nullable,
	obj,
	oneOf,
	type PiRoamPrincipal,
	plugin,
	SessionId,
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

const WORDS = {
	none: "none are set for this project",
	unknown: "never ran on it",
	passed: "passed for the files as they are",
	failed: "failed",
	stale: "ran before something changed since",
	running: "are running",
} as const;

/**
 * How the project's checks stand in `session`, in words; `""` where the plugin isn't on: that is asked of Pi first, as
 * one that isn't there would be waited for.
 */
export async function checksOf(
	session: WorkspaceId,
	{ plugins }: Pick<ServerRuntime, "plugins">,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<string> {
	const there = plugins
		.rows()
		.all.some(
			({ manifest, verdict, switch: turned }) =>
				manifest?.name === CHECKS &&
				verdict.kind === "chosen" &&
				(turned?.kind === "required" || turned?.on === true),
		);
	if (!there) return "";
	return WORDS[(await (await ctx.get(Checks, {})).standing({ session: sessionOf(session) }, ctx)).standing];
}
