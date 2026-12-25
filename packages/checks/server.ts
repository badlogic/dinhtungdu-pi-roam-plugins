// A session's checks on the server: as its page shows and steers them, what its own agent asks, and what other plugins
// may.
import {
	type Admission,
	type AdmitSelf,
	allow,
	type Ctx,
	constant,
	defineFacet,
	deny,
	type PiRoamPrincipal,
	type SessionId,
	type Watchable,
} from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, givesTo, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { Checks } from "./contract.server.ts";
import { AgentChecks, type Now, SessionChecks } from "./contract.ts";
import { Goals, serveGoals, turnEnded } from "./goals.ts";
import { Keeper, projectOf, serveKeeper, toTheEnd } from "./keeper.ts";
import { offerPills } from "./pills.server.ts";
import { standingOf } from "./rules.ts";
import { ChecksStore, serveStore } from "./store.ts";

/** The person who calls, whose words they are. */
const personOf = ({ principal }: Ctx<PiRoamPrincipal>) =>
	principal?.kind === "person" ? { person: principal.person, name: principal.name } : null;

export default defineFacet((host) => {
	offerPills(host);
	serveStore(host);
	serveKeeper(host);
	serveGoals(host);
	host.serve(Checks, (_params, self) => {
		const runtime = self.registry(ServerRuntime);
		return {
			standing: ({ session }) =>
				toTheEnd(runtime.value, session, async (keeper, ctx) => ({ standing: await keeper.standing({}, ctx) })),
			run: ({ session }) => toTheEnd(runtime.value, session, (keeper, ctx) => keeper.run({}, ctx)),
		};
	});
	host.serve(
		SessionChecks,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(ChecksStore, {});
			const keeper = self.get(Keeper, { session });
			const goals = self.get(Goals, { session });
			const runtime = self.registry(ServerRuntime);
			return {
				now: self.derive(
					[
						keeper.live,
						self.liveQuery(store.projects.all, {}, { first: 500 }),
						self.liveQuery(store.sessions.one, { session }, { first: 1 }),
					],
					([live, projects, sessions]): Now => {
						const project = projectOf(projects.rows, live);
						const { run = null, goal = null } = sessions.rows[0] ?? {};
						const commands = [...(project?.commands ?? [])];
						const standing = standingOf(commands, run, live.tree);
						return {
							looked: live.looked,
							standing: live.running === null ? standing : "running",
							commands,
							proposed: project?.proposed ?? null,
							results: [...(live.running ?? run?.results ?? [])],
							at: run?.at ?? 0,
							moved: run?.tree === "",
							goal,
							problem: live.problem,
						};
					},
				),
				suggested: (_args, ctx) => keeper.suggested({}, ctx),
				use: ({ commands }, ctx) => keeper.use({ commands }, ctx),
				dismiss: (_args, ctx) => keeper.dismiss({}, ctx),
				run: async () => {
					await toTheEnd(runtime.value, session, (held, ctx) => held.run({}, ctx));
					return null;
				},
				stop: (_args, ctx) => goals.stop({}, ctx),
				aim: ({ text, rounds }, ctx) => goals.aim({ text, rounds, by: personOf(ctx) }, ctx),
			};
		},
		{
			// They run commands where the session works: whoever may choose where that is could have them run anyway.
			admit: ({ session }, principal, self) => admitted(self, session, principal),
		},
	);
	host.serve(
		AgentChecks,
		({ session }, _principal, _admitted, self) => {
			const keeper = self.get(Keeper, { session });
			const runtime = self.registry(ServerRuntime);
			return {
				propose: async ({ commands }, ctx) => {
					const { proposed } = await keeper.propose({ commands }, ctx);
					return { kind: proposed === null ? "same" : "proposed" };
				},
				run: () => toTheEnd(runtime.value, session, (held, ctx) => held.run({}, ctx)),
				ended: async (how) => {
					turnEnded(runtime.value, session, how);
					return null;
				},
			};
		},
		{
			admit: ({ session }, principal) =>
				constant(
					principal.kind === "worker" && principal.session === session
						? IN
						: deny("checks: only the session itself"),
				),
		},
	);
});

function admitted(
	self: AdmitSelf,
	session: SessionId,
	principal: PiRoamPrincipal,
): Watchable<Admission<Record<string, never>>> {
	return self.derive([givesTo(self, session, callerOfPrincipal(principal))], ([answers]) =>
		principal.kind === "person" &&
		Object.values(answers).some(({ kind, ticks }) => kind === AgentKind.name && ticks.includes("configure"))
			? IN
			: OUT,
	);
}
const IN = allow({});
const OUT = deny("checks: not yours to run here");
