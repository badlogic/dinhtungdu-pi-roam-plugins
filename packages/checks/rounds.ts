// What is kept of how each session's work is proven: where the work began, whether its points wait for their turn or are
// tried now and by whom, and how often they failed. It outlives a restart of Pi. Server code of this plugin only: it
// checks no caller.
import {
	arr,
	bool,
	eq,
	type FacetHost,
	int,
	json,
	method,
	nullable,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Base } from "./change.ts";
import { checksPlugin } from "./plugin.ts";

const ROUND = {
	session: SessionId,
	machine: str<MachineId>(),
	/** Where the work that is to be proven began (`null`: not known). */
	base: json(nullable(Base), { version: 1 }),
	/** That work is done and settled: the next begins with what is said next. */
	settled: bool(),
	/** Its points were said for it, and not only for work before. */
	said: bool(),
	/** `looks`: whether there is something to try is found out; `waits`: for its turn; `tries`: an agent tries its points; `ends`: it has, and
	 * is let go; `""`: none of it. */
	state: str<"" | "looks" | "waits" | "tries" | "ends">(),
	/** Since when (epoch ms). */
	since: int(),
	/** The conversation of the agent that tries them (`""`: none now). */
	conversation: str(),
	/** The points of a mended fault: they count once they were seen to fail before. */
	mends: json(arr(int()), { version: 1 }),
	/** How often they failed in a row, with the agent's mending in between. */
	failed: int(),
	/** How often files changed under the one who tried. */
	moved: int(),
	/** The files that were looked at last, and need no second look. */
	looked: str(),
	/** The one who tries was told what is missing still. */
	reminded: bool(),
	/** Why the last time came to nothing, as a message of ours (`""`: it didn't). */
	trouble: str(),
};
export const Round = obj({ ...ROUND, base: nullable(Base), mends: arr(int()) });
export type Round = Static<typeof Round>;

export const freshRound = (session: SessionId): Round => ({
	session,
	machine: "" as MachineId,
	base: null,
	settled: false,
	said: false,
	state: "",
	since: 0,
	conversation: "",
	mends: [],
	failed: 0,
	moved: 0,
	looked: "",
	reminded: false,
	trouble: "",
});

const Rounds = checksPlugin.table("rounds", {
	version: 1,
	columns: ROUND,
	key: ["session"],
	indexes: { by_state: ["state"] },
});

export const RoundStore = checksPlugin.local("rounds", {
	version: 1,
	params: {},
	members: {
		rounds: queries(Round, {
			one: obj({ session: SessionId }),
			in: obj({ state: str<"" | "looks" | "waits" | "tries" | "ends">() }),
		}),
		put: method(Round),
		drop: method(obj({ session: SessionId })),
	},
});

export function serveRounds(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(RoundStore, (_params, self) => {
		const rounds = self.table(Rounds);
		return {
			rounds: self.queries(
				rounds,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ session }: { session: SessionId }) => query(Rounds).where((row) => eq(row.session, session)),
					in: ({ state }: { state: Round["state"] }) => query(Rounds).where((row) => eq(row.state, state)),
				},
			),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(rounds, row);
					return null;
				}, ctx),
			drop: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(rounds, key);
					return null;
				}, ctx),
		};
	});
}
