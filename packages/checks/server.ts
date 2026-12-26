// A session's proof on the server: as its page shows and steers them, what its own agent asks, and what other plugins
// may.
import {
	type Admission,
	type AdmitSelf,
	allow,
	BACKGROUND_CONTEXT,
	type Ctx,
	constant,
	defineFacet,
	deny,
	invalid,
	type PiRoamPrincipal,
	type Reference,
	type SessionId,
	type Watchable,
} from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, givesTo, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { Checks, Proof } from "./contract.server.ts";
import { AgentChecks, type Now, SessionChecks } from "./contract.ts";
import { Goals, serveGoals, turnEnded } from "./goals.ts";
import { Keeper, projectOf, serveKeeper, toTheEnd } from "./keeper.ts";
import { offerPills } from "./pills.server.ts";
import { briefOf, pointsNow, tallyOf, wholeOf } from "./points.ts";
import { NOT_ASKED, ProofStore, Proving, serveProofs, TRIES } from "./proofs.ts";
import { standingOf } from "./rules.ts";
import { ChecksStore, serveStore } from "./store.ts";

/** The person who calls, whose words they are. */
const personOf = ({ principal }: Ctx<PiRoamPrincipal>) =>
	principal?.kind === "person" ? { person: principal.person, name: principal.name } : null;

type Server = Ctx<PiRoamPrincipal>;

export default defineFacet((host) => {
	offerPills(host);
	serveStore(host);
	serveKeeper(host);
	serveGoals(host);
	serveProofs(host);
	host.serve(Checks, (_params, self) => {
		const runtime = self.registry(ServerRuntime);
		return {
			standing: ({ session }) =>
				toTheEnd(runtime.value, session, async (keeper, ctx) => ({ standing: await keeper.standing({}, ctx) })),
			run: ({ session }) => toTheEnd(runtime.value, session, (keeper, ctx) => keeper.run({}, ctx)),
		};
	});
	host.serve(Proof, (_params, self) => {
		const runtime = self.registry(ServerRuntime);
		// To the end, as above: whoever asked may be gone, and nothing else holds the session's files.
		const of = <T>(session: SessionId, does: (proving: Reference<typeof Proving>, ctx: Server) => Promise<T>) =>
			toTheEnd(runtime.value, session, async (_keeper, ctx) => does(await ctx.get(Proving, { session }), ctx));
		const done = ({ refused }: { readonly refused: string }) => {
			if (refused !== "") throw invalid("args", `checks: ${refused}`);
			return null;
		};
		return {
			say: async ({ session, points }) => done(await of(session, (proving, ctx) => proving.say({ points }, ctx))),
			points: ({ session }) =>
				of(session, async (proving, ctx) => ({ points: (await proving.points({}, ctx)).map(briefOf) })),
			prove: async ({ session, by }) => done(await of(session, (proving, ctx) => proving.let({ by }, ctx))),
		};
	});
	host.serve(
		SessionChecks,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(ChecksStore, {});
			const keeper = self.get(Keeper, { session });
			const goals = self.get(Goals, { session });
			const proofs = self.get(ProofStore, {});
			const runtime = self.registry(ServerRuntime);
			const points = self.derive(
				[
					keeper.live,
					self.liveQuery(proofs.lists.one, { session }, { first: 1 }),
					self.liveQuery(proofs.tries.of, { session }, { first: TRIES }),
				],
				([live, lists, tries]) => pointsNow(lists.rows[0]?.points ?? [], tries.rows, live.tree),
			);
			return {
				points,
				now: self.derive(
					[
						keeper.live,
						self.liveQuery(store.projects.all, {}, { first: 500 }),
						self.liveQuery(store.sessions.one, { session }, { first: 1 }),
						points,
					],
					([live, projects, sessions, points]): Now => {
						const project = projectOf(projects.rows, live);
						const { run = null, goal = null } = sessions.rows[0] ?? {};
						const commands = [...(project?.commands ?? [])];
						const standing = live.running === null ? standingOf(commands, run, live.tree) : "running";
						const tally = tallyOf(points);
						return {
							looked: live.looked,
							standing,
							tally,
							whole: wholeOf(standing, tally),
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
			const store = self.get(ProofStore, {});
			const runtime = self.registry(ServerRuntime);
			/** Does something with the points this session is to prove, or with its own. */
			const proving = <T>(
				does: (proving: Reference<typeof Proving>, proves: boolean, ctx: Server) => Promise<T>,
			): Promise<T> =>
				runtime.value.host.root(async (ctx) => {
					const leave = (await store.leaves.one.page({ prover: session }, 1, ctx)).items[0];
					const of = leave?.session ?? session;
					return does(await ctx.get(Proving, { session: of }), leave !== undefined, ctx);
				}, BACKGROUND_CONTEXT);
			return {
				say: ({ points }) =>
					proving(async (held, proves, ctx) => {
						if (proves) return { refused: "You prove another session's points here, and say none.", points: [] };
						const { refused } = await held.say({ points }, ctx);
						return { refused, points: (await held.points({}, ctx)).map(briefOf) };
					}),
				points: () =>
					proving(async (held, proves, ctx) => {
						const { refused, points } = proves
							? await held.begin({ by: session }, ctx)
							: { refused: "", points: await held.points({}, ctx) };
						return { proves, refused, points: points.map(briefOf) };
					}),
				shelf: async (_args, ctx) => {
					const leave = (await store.leaves.one.page({ prover: session }, 1, ctx)).items[0];
					return leave === undefined ? { refused: NOT_ASKED, place: "" } : { refused: "", place: leave.session };
				},
				prove: (given) => proving((held, _proves, ctx) => held.put({ by: session, given }, ctx)),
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
