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
	type MessageData,
	type PiRoamPrincipal,
	type Reference,
	type SessionId,
	type Watchable,
} from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, givesTo, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { Checks, Proof } from "./contract.server.ts";
import { AgentChecks, type Now, SessionChecks } from "./contract.ts";
import { Drive, drives } from "./drive.ts";
import { Goals, serveGoals, turnEnded } from "./goals.ts";
import { Keeper, projectOf, serveKeeper, toTheEnd } from "./keeper.ts";
import { offerPills } from "./pills.server.ts";
import { briefOf, pointsNow, tallyOf, wholeOf } from "./points.ts";
import { NOT_ASKED, ProofStore, Proving, serveProofs, TRIES } from "./proofs.ts";
import { goesOn, isGoing, Prover, serveProver } from "./prover.ts";
import { RoundStore, serveRounds } from "./rounds.ts";
import { standingOf } from "./rules.ts";
import { provesIn, serveSettings } from "./settings.server.ts";
import { ChecksStore, serveStore } from "./store.ts";

/** The person who calls, whose words they are. */
const personOf = ({ principal }: Ctx<PiRoamPrincipal>) =>
	principal?.kind === "person" ? { person: principal.person, name: principal.name } : null;

type Server = Ctx<PiRoamPrincipal>;
/** How often it is looked whether a session's points are through (ms). */
const LOOK = 1_000;

export default defineFacet((host) => {
	offerPills(host);
	serveStore(host);
	serveKeeper(host);
	serveGoals(host);
	serveProofs(host);
	serveRounds(host);
	serveProver(host);
	serveSettings(host);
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
			say: async ({ session, points }) =>
				of(session, async (proving, ctx) => {
					done(await proving.say({ points }, ctx));
					return (await ctx.get(Prover, { session })).said({}, ctx);
				}),
			points: ({ session }) =>
				of(session, async (proving, ctx) => {
					const { items } = await (await ctx.get(RoundStore, {})).rounds.one.page({ session }, 1, ctx);
					return {
						points: (await proving.points({}, ctx)).map(briefOf),
						trying: items[0] !== undefined && goesOn(items[0]),
					};
				}),
			on: ({ session }) =>
				runtime.value.host.root(
					async (ctx) => ({ on: drives(runtime.value) && (await provesIn(session, ctx)) }),
					BACKGROUND_CONTEXT,
				),
			finished: ({ session }) =>
				of(session, async (_proving, ctx) => (await ctx.get(Prover, { session })).finished({}, ctx)),
			settled: async ({ session }) => {
				const going = () =>
					runtime.value.host.root(async (ctx) => {
						const { items } = await (await ctx.get(RoundStore, {})).rounds.one.page({ session }, 1, ctx);
						return items[0] !== undefined && goesOn(items[0]);
					}, BACKGROUND_CONTEXT);
				while (await going()) await new Promise((resolve) => setTimeout(resolve, LOOK));
				return of(session, async (proving, ctx) => ({
					points: (await proving.points({}, ctx)).map((point) => ({
						...briefOf(point),
						machine: point.last?.machine ?? "",
						steps: point.standing === "untried" ? [] : (point.last?.steps ?? []),
					})),
				}));
			},
			stop: ({ session }) =>
				of(session, async (_proving, ctx) => (await ctx.get(Prover, { session })).leave({}, ctx)),
			prove: async ({ session, by }) =>
				by === undefined
					? of(session, async (_proving, ctx) => (await ctx.get(Prover, { session })).ask({}, ctx))
					: done(await of(session, (proving, ctx) => proving.let({ by, conversation: "" }, ctx))),
		};
	});
	host.serve(
		SessionChecks,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(ChecksStore, {});
			const keeper = self.get(Keeper, { session });
			const goals = self.get(Goals, { session });
			const proofs = self.get(ProofStore, {});
			const rounds = self.get(RoundStore, {});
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
						self.liveQuery(rounds.rounds.one, { session }, { first: 1 }),
					],
					([live, projects, sessions, points, rounds]): Now => {
						const project = projectOf(projects.rows, live);
						const { run = null, goal = null } = sessions.rows[0] ?? {};
						const commands = [...(project?.commands ?? [])];
						const standing = live.running === null ? standingOf(commands, run, live.tree) : "running";
						const tally = tallyOf(points);
						const { state = "", since = 0, conversation = "", trouble = "" } = rounds.rows[0] ?? {};
						return {
							looked: live.looked,
							standing,
							tally,
							whole: state === "tries" ? "running" : wholeOf(standing, tally),
							commands,
							proposed: project?.proposed ?? null,
							results: [...(live.running ?? run?.results ?? [])],
							at: run?.at ?? 0,
							moved: run?.tree === "",
							goal,
							problem: live.problem,
							able: drives(runtime.value),
							trying: !isGoing({ state }) ? null : { waits: state === "waits", at: since, conversation },
							trouble: trouble === "" ? null : (JSON.parse(trouble) as MessageData),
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
				// To the end, though the page is closed.
				prove: () =>
					runtime.value.host.root(
						async (ctx) => (await ctx.get(Prover, { session })).ask({}, ctx),
						BACKGROUND_CONTEXT,
					),
				leave: () =>
					runtime.value.host.root(
						async (ctx) => (await ctx.get(Prover, { session })).leave({}, ctx),
						BACKGROUND_CONTEXT,
					),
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
			/** What `conversation` may prove: an agent of its own its session's points, or a session another's. */
			const leaveOf = async (conversation: string, ctx: Server) => {
				for (const prover of [`${session}/${conversation}`, session]) {
					const leave = (await store.leaves.one.page({ prover }, 1, ctx)).items[0];
					if (leave !== undefined)
						return { of: leave.session, by: session, conversation: prover === session ? "" : conversation };
				}
				return undefined;
			};
			type Leave = Awaited<ReturnType<typeof leaveOf>>;
			/** Does something with the points this conversation is to prove, or with its session's own. */
			const proving = <T>(
				conversation: string,
				does: (proving: Reference<typeof Proving>, leave: Leave, ctx: Server) => Promise<T>,
			): Promise<T> =>
				runtime.value.host.root(async (ctx) => {
					const leave = await leaveOf(conversation, ctx);
					return does(await ctx.get(Proving, { session: leave?.of ?? session }), leave, ctx);
				}, BACKGROUND_CONTEXT);
			const toProver = <T>(does: (prover: Reference<typeof Prover>, ctx: Server) => Promise<T>) =>
				runtime.value.host.root(async (ctx) => does(await ctx.get(Prover, { session }), ctx), BACKGROUND_CONTEXT);
			return {
				say: ({ conversation, points }) =>
					proving(conversation, async (held, leave, ctx) => {
						if (leave !== undefined)
							return { refused: "You prove another agent's points here, and say none.", points: [] };
						const { refused } = await held.say({ points }, ctx);
						if (refused === "") await (await ctx.get(Prover, { session })).said({}, ctx);
						return { refused, points: (await held.points({}, ctx)).map(briefOf) };
					}),
				points: ({ conversation }) =>
					proving(conversation, async (held, leave, ctx) => {
						const { refused, points } =
							leave === undefined
								? { refused: "", points: await held.points({}, ctx) }
								: await held.begin({ by: leave.by, conversation: leave.conversation }, ctx);
						return { proves: leave !== undefined, refused, points: points.map(briefOf) };
					}),
				shelf: ({ conversation }) =>
					runtime.value.host.root(async (ctx) => {
						const leave = await leaveOf(conversation, ctx);
						return leave === undefined ? { refused: NOT_ASKED, place: "" } : { refused: "", place: leave.of };
					}, BACKGROUND_CONTEXT),
				driven: ({ conversation, run, before }) =>
					runtime.value.host.root(async (ctx) => {
						const no = (refused: string) => ({ refused, run: null, before: null });
						const leave = await leaveOf(conversation, ctx);
						if (leave === undefined) return no(NOT_ASKED);
						if (!drives(runtime.value)) return no("Nothing here runs an app.");
						const drive = await ctx.get(Drive, {});
						const now = await drive.record({ session, run }, ctx);
						if (run === "" || now === null) return no(`There is no run ${run}.`);
						const tree = (await keeper.files({}, ctx)).tree;
						const of = async ({ doctor }: NonNullable<typeof now>) =>
							doctor === null || doctor.changed > 0
								? ""
								: (await keeper.filesAt({ commit: doctor.commit }, ctx)).tree;
						// One of its own trying: what the agent that did the work ran before is no proof of it.
						const since =
							(await store.leaves.one.page({ prover: `${session}/${conversation}` }, 1, ctx)).items[0]?.at ?? 0;
						if (now.from < since) return no("That run is from before you began: use the app yourself.");
						const on = await of(now);
						if (on !== "" && on !== tree) return no("That run was on another commit than the files as they are.");
						if (before === "") return { refused: "", run: now, before: null };
						const earlier = await drive.record({ session, run: before }, ctx);
						if (earlier === null || earlier.run === run) return no(`There is no run ${before} from before.`);
						if (earlier.doctor === null || earlier.doctor.changed > 0)
							return no("That earlier run has to be on the commit from before: `start` with `at`.");
						return { refused: "", run: now, before: earlier };
					}, BACKGROUND_CONTEXT),
				prove: ({ conversation, given }) =>
					proving(conversation, (held, leave, ctx) =>
						held.put({ by: session, conversation: leave?.conversation ?? "", given }, ctx),
					),
				began: () => toProver((prover, ctx) => prover.began({}, ctx)),
				tried: (how) => toProver((prover, ctx) => prover.tried(how, ctx)),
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
