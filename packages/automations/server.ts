// The automations on the server: what one is for whoever may read or steer it, and what keeps and runs them.
import {
	allow,
	BACKGROUND_CONTEXT,
	constant,
	defineFacet,
	deny,
	invalid,
	reportError,
	Workspace,
} from "@earendil-works/pi-roam/v1";
import { makeThing, ServerRuntime, serveSelections, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { AllAutomations, AutomationKind, Beside, ProjectsHere, SessionsHere, type State } from "./contract.ts";
import { Keeper, serveKeeper } from "./keeper.ts";
import { offerPills } from "./pills.server.ts";
import { LIMIT, made } from "./rules.ts";
import { byTheRules, type Row, Store, serveStore } from "./store.ts";

export default defineFacet((host) => {
	serveStore(host);
	offerPills(host);
	serveKeeper(host);
	serveSelections(host, [AllAutomations, ProjectsHere, SessionsHere]);
	thingServer(host, AutomationKind, {
		// A page of before reads on until it reloads with the plugin.
		accepts: {
			1: {
				state: { now: ({ quiet: _quiet, nothings: _nothings, failures: _failures, ...state }) => state },
				methods: { change: { args: (given) => given } },
			},
			2: { state: { now: ({ nothings: _nothings, failures: _failures, ...state }) => state } },
		},
		implement: ({ thing, self }) => {
			const store = self.get(Store, {});
			const runtime = self.registry(ServerRuntime);
			return {
				now: () =>
					self.derive([self.liveQuery(store.rows.one, { thing }, { first: 1 })], ([{ rows }]) => shown(rows[0])),
				change: (change, ctx) => store.change({ thing, change, at: Date.now() }, ctx),
				turn: ({ on }, ctx) => store.turn({ thing, on, at: Date.now() }, ctx),
				run: async (_args, ctx) => {
					const now = Date.now();
					await store.take({ thing, id: `${thing}:${now}`, at: now, byHand: true }, ctx);
					// It is stored: it begins behind the answer.
					void runtime.value.host
						.root(async (server) => {
							await (await server.get(Keeper, {})).step({ thing }, server);
						}, BACKGROUND_CONTEXT)
						.catch((error: unknown) => reportError("automations: running one now", error));
					return null;
				},
				remove: async (_args, ctx) => {
					await (await ctx.get(Things, {})).remove({ thing }, ctx);
					return null;
				},
			};
		},
		making: async ({ thing, input, by }, ctx) => {
			const { limit = LIMIT, quiet = false, ...given } = input;
			const now = byTheRules(() => made({ ...given, limit, quiet }, Date.now()));
			const person = by.kind === "person" ? by.person : null;
			await (await ctx.get(Store, {})).put({ thing, person, now }, ctx);
		},
		deleted: async (thing, ctx) => {
			await (await ctx.get(Store, {})).drop({ thing }, ctx);
		},
	});
	host.serve(
		Beside,
		({ session }, _principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);
			return {
				make: ({ name, input }, ctx) =>
					runtime.value.host.root(async (server) => {
						const { parent } = (await server.get(Workspace, { workspace: session })).info.value;
						if (parent === null) throw invalid("args", "automations: this session is in no project");
						const by = { kind: "agent", session } as const;
						const things = await server.get(Things, {});
						return (await makeThing(things, AutomationKind, { workspace: parent, name, input, by }, server))
							.thing;
					}, ctx),
				nothingNew: (given, ctx) =>
					runtime.value.host.root(
						async (server) => (await server.get(Store, {})).nothingNew({ ...given, session }, server),
						ctx,
					),
			};
		},
		{
			admit: ({ session }, principal) =>
				constant(principal.kind === "worker" && principal.session === session ? IN : OUT),
		},
	);
});

/** Only the session's own agents. */
const IN = allow({});
const OUT = deny("automations: only the session itself");

const NONE: State = {
	prompt: "",
	when: { kind: "every", minutes: 60 },
	zone: "UTC",
	limit: LIMIT,
	quiet: false,
	day: "",
	count: 0,
	on: false,
	due: null,
	running: null,
	last: null,
	nothings: [],
	failures: [],
};

/** One as it is read: without the ids and the steps of a run. */
function shown(row: Row | undefined): State {
	if (row === undefined) return NONE;
	const { running, ...rest } = row.now;
	if (running === null) return { ...rest, running };
	const { at, late, session } = running;
	return { ...rest, running: { at, late, session } };
}
