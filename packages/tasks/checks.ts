// What `tung.checks` lets other plugins' server code ask, as its `contract.server.ts` declares it: a copy, since a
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

const ofSession = obj({ session: SessionId });
const Result = obj({
	command: str(),
	state: oneOf("waiting", "running", "passed", "failed"),
	exit: nullable(int()),
	output: str(),
	took: int(),
});

export const Checks = plugin("tung.checks").local("checks", {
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

/** How long an answer may take (ms): where the plugin isn't on none ever comes, as it is waited for. */
const WITHIN = 2_000;

/** How the project's checks stand in `session`, in words; `""` where the plugin isn't on. */
export async function checksOf(session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<string> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const asked = async () =>
		WORDS[(await (await ctx.get(Checks, {})).standing({ session: sessionOf(session) }, ctx)).standing];
	try {
		return await Promise.race([
			asked(),
			new Promise<string>((resolve) => {
				timer = setTimeout(() => resolve(""), WITHIN);
			}),
		]);
	} catch {
		return "";
	} finally {
		clearTimeout(timer);
	}
}
