// A project's work on the server: as people see and steer it, and what the sessions themselves ask and say.
import {
	allow,
	BACKGROUND_CONTEXT,
	type Ctx,
	constant,
	defineFacet,
	deny,
	invalid,
	type PiRoamPrincipal,
	type Reference,
	Request,
	type RequestId,
	type SessionId,
	sessionOf,
	ThingsList,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, serveRequestTypes, serveSelections, thingServer } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { serveAsked } from "./asked.ts";
import { serveClock } from "./clock.ts";
import { Conversations, type Did, type Settings, type Task, type TasksId, TasksKind, Work } from "./contract.ts";
import { Crew, GO_ON, goOn, serveCrew } from "./crew.ts";
import { decisionOf, LEAD, openOf } from "./decisions.ts";
import { Machines, serveMachines } from "./machine.ts";
import * as manage from "./manage.ts";
import { line, note, type Project } from "./manage.ts";
import { messages } from "./messages.ts";
import { serveNaming } from "./naming.ts";
import { serveProjects } from "./projects.ts";
import { toV8 } from "./proof.ts";
import { tellReplies } from "./replies.ts";
import { DecisionRequest } from "./request.ts";
import { moved, RuleError, without } from "./rules.ts";
import { leading as guide } from "./said.ts";
import { AwakeInProject } from "./sessions.ts";
import { serveSettling } from "./settling.ts";
import { seen } from "./sight.ts";
import { CONVERSATION, serveStore, WorkStore } from "./store.ts";
import { type Stored, TasksValue } from "./stored.ts";
import { trustOf } from "./trust.ts";
import { spotOf } from "./where.ts";

/** What a rule refuses, said to whoever asked. */
async function byTheRules<T>(work: Promise<T>): Promise<T> {
	try {
		return await work;
	} catch (error) {
		if (!(error instanceof RuleError)) throw error;
		throw invalid("args", `tasks: ${error.message}`, { message: messages.message("rule", error.message) });
	}
}

/** How long an idle session still counts as one that may be gone on with (ms). */
const LATELY = 30 * 24 * 60 * 60_000;

/** What a page of before knows: a number at once, which nothing goes by any more. */
const AT_ONCE_WAS = 3;
const settingsV5 = (settings: Settings) => ({ ...settings, atOnce: AT_ONCE_WAS });
const settingsV4 = ({ archives: _archives, ...settings }: Settings) => ({ ...settings, atOnce: AT_ONCE_WAS });
const withoutAtOnce = <T extends { readonly atOnce?: number | undefined }>({ atOnce: _atOnce, ...given }: T) => given;
/** Nothing was chosen for the conversation then. */
const TALK_AS_IT_IS = { talk: { args: (given: object) => given } };
const AS_IT_IS = { set: { args: withoutAtOnce }, ...TALK_AS_IT_IS };
const taskV8 = ({ pictures, ...task }: Task) => ({ ...task, pictures: pictures.map(toV8) });
const taskV5 = ({
	wait: _wait,
	trouble: _trouble,
	request: _request,
	cost: _cost,
	model: _model,
	pictures: _pictures,
	landed: _landed,
	...task
}: Task) => task;
const taskV3 = (task: Task) => {
	const { said: _said, ...rest } = taskV5(task);
	return rest;
};
const taskV2 = (task: Task) => {
	const { worked: _worked, ...rest } = taskV3(task);
	return rest;
};

/** The person who calls, whose words they are. */
const personOf = ({ principal }: Ctx<PiRoamPrincipal>) =>
	principal?.kind === "person" ? { person: principal.person, name: principal.name } : null;

export default defineFacet((host, self) => {
	serveRequestTypes(self, [DecisionRequest]);
	serveStore(host);
	serveAsked(host);
	serveSettling(host);
	serveCrew(host);
	serveNaming(host);
	serveProjects(host);
	serveMachines(host);
	serveClock(host);
	tellReplies(host);
	serveSelections(host, [AwakeInProject]);
	thingServer(host, TasksKind, {
		values: [TasksValue],
		// A page of before reads on until it reloads with the plugin.
		accepts: {
			1: {
				state: { tasks: () => [], settings: ({ lands }) => ({ running: true, atOnce: AT_ONCE_WAS, lands }) },
				methods: {
					set: { args: ({ lands }) => ({ lands }) },
					add: "refuse",
					plan: "refuse",
					change: "refuse",
				},
			},
			2: { state: { tasks: (tasks) => tasks.map(taskV2), settings: settingsV4 }, methods: AS_IT_IS },
			3: { state: { tasks: (tasks) => tasks.map(taskV3), settings: settingsV4 }, methods: AS_IT_IS },
			4: { state: { tasks: (tasks) => tasks.map(taskV5), settings: settingsV4 }, methods: AS_IT_IS },
			5: { state: { tasks: (tasks) => tasks.map(taskV5), settings: settingsV5 }, methods: AS_IT_IS },
			6: {
				state: { tasks: (tasks) => tasks.map(taskV8), outlook: ({ busy, next }) => ({ busy, next }) },
				methods: TALK_AS_IT_IS,
			},
			7: { state: { tasks: (tasks) => tasks.map(taskV8) }, methods: TALK_AS_IT_IS },
			8: { state: { tasks: (tasks) => tasks.map(taskV8) }, methods: TALK_AS_IT_IS },
			9: { methods: TALK_AS_IT_IS },
		},
		implement: ({ thing, workspace, self }) => {
			const stored = TasksValue.at(self, thing);
			const crew = self.get(Crew, { list: thing });
			const runtime = self.registry(ServerRuntime);
			const change = async (fn: (now: Stored) => Stored, ctx: Ctx<PiRoamPrincipal>): Promise<null> => {
				await byTheRules(stored.update(fn, ctx));
				goOn(runtime.value, thing, workspace);
				return null;
			};
			const decide = async (decision: number, text: string, ctx: Ctx<PiRoamPrincipal>) => {
				await byTheRules(
					(async () => {
						const { state, request } = decisionOf(stored.value.value.decisions, decision);
						// Pi's request is settled first, and by them: of two who answer at once one comes second.
						if (state === "open" && request !== "")
							await withTicks(await ctx.get(Request, { request: request as RequestId }), "respond")?.answer(
								{ answer: { text } },
								ctx,
							);
						await crew.decide({ workspace, decision, text, by: personOf(ctx) }, ctx);
					})(),
				);
				return {};
			};
			const trust = (ctx: Ctx<PiRoamPrincipal>) => {
				const { trusted, conversation } = stored.value.value;
				return runtime.value.host.root(
					(server) => trustOf({ project: workspace, conversation, on: trusted }, server),
					ctx,
				);
			};
			return {
				tasks: () => self.derive([stored.value], ([now]) => now.tasks),
				settings: () => self.derive([stored.value], ([now]) => now.settings),
				conversation: () => self.derive([stored.value], ([now]) => now.conversation),
				outlook: () =>
					self.derive([stored.value], ([{ watch }]) => ({
						busy: watch.busy,
						next: watch.next,
						looks: watch.looks,
					})),
				decisions: () => self.derive([stored.value], ([now]) => now.decisions),
				decide: ({ decision, text }, ctx) => decide(decision, text, ctx),
				other: async (given, ctx) => {
					await crew.other(given, ctx);
					return {};
				},
				find: async (given, ctx) => ({ entry: await byTheRules(crew.find(given, ctx)) }),
				trust: (_args, ctx) => trust(ctx),
				setTrusted: async ({ on }, ctx) => {
					await stored.update((now: Stored) => ({ ...now, trusted: on }), ctx);
					return trust(ctx);
				},
				talk: ({ model = null }, ctx) => crew.talk({ workspace, model }, ctx),
				start: async ({ task }, ctx) => {
					await byTheRules(crew.start({ workspace, task }, ctx));
					return {};
				},
				stop: async ({ task }, ctx) => {
					await byTheRules(crew.stop({ workspace, task }, ctx));
					return {};
				},
				goOn: async ({ task }, ctx) => {
					await byTheRules(crew.tell({ workspace, task, text: GO_ON, by: personOf(ctx), when: "now" }, ctx));
					return {};
				},
				remove: ({ task }, ctx) => change((now) => ({ ...now, tasks: without(now.tasks, task) }), ctx),
				set: (given, ctx) => change((now) => ({ ...now, settings: { ...now.settings, ...given } }), ctx),
				answer: async ({ task, text }, ctx) => {
					const [first] = openOf(stored.value.value.decisions).filter((one) => one.task === task);
					if (first !== undefined) {
						await decide(first.id, text, ctx);
						return null;
					}
					await byTheRules(crew.tell({ workspace, task, text, by: personOf(ctx), when: "now" }, ctx));
					return null;
				},
				land: async ({ task }, ctx) => ({
					landed: (await byTheRules(crew.land({ workspace, task }, ctx))).kind !== "conflict",
				}),
				done: ({ task }, ctx) =>
					change((now) => ({ ...now, tasks: moved(now.tasks, task, "done", "", Date.now()) }), ctx),
				again: ({ task }, ctx) => byTheRules(crew.again({ workspace, task }, ctx)),
			};
		},
	});
	host.serve(
		Conversations,
		(_params, _principal, _admitted, self) => {
			const store = self.get(WorkStore, {});
			return {
				all: self.derive([self.liveQuery(store.rows.conversations, {}, { first: 500 })], ([{ rows }]) =>
					rows.map(({ session, workspace }) => ({ session, project: workspace })),
				),
			};
		},
		// Ids alone: what is behind them is let in on by itself.
		{ admit: (_params, principal) => constant(principal.kind === "person" ? IN : OUT) },
	);
	host.serve(
		Work,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(WorkStore, {});
			const runtime = self.registry(ServerRuntime);
			const machines = self.get(Machines, {});
			const rowOf = async (ctx: Ctx<PiRoamPrincipal>) => (await store.rows.one.page({ session }, 1, ctx)).items[0];
			const crewOf = (list: TasksId, ctx: Ctx<PiRoamPrincipal>) => ctx.get(Crew, { list });
			/** The work of the project the session is in, whatever its part in it. */
			const work = async (ctx: Ctx<PiRoamPrincipal>) => {
				const row = await rowOf(ctx);
				if (row !== undefined) return { list: row.list, workspace: row.workspace };
				return runtime.value.host.root(async (server) => {
					const workspace = (await server.get(Workspace, { workspace: session })).info.value.parent;
					if (workspace !== null) {
						const listed = await (
							await server.get(ThingsList, { workspace, kind: TasksKind.name, from: "" })
						).list.watch(server);
						const found = listed.value.rows.findLast((one) => one.from === null);
						await listed.stop();
						if (found !== undefined) return { list: found.thing as TasksId, workspace };
					}
					throw invalid("args", "tasks: this session is in no project");
				}, ctx);
			};
			const workOf = (list: TasksId, ctx: Ctx<PiRoamPrincipal>) =>
				runtime.value.host.root(async (server) => {
					const { workspace } = await work(server);
					const held = await server.get(TasksKind.contract, { workspace, thing: list });
					return {
						settings: held.settings!.value,
						tasks: [...held.tasks!.value],
						decisions: [...held.decisions!.value],
					};
				}, ctx);
			/** Whether a person's message has it do what it does now. */
			const isAsked = async (ctx: Ctx<PiRoamPrincipal>) =>
				(await runtime.value.host.root((server) => seen(session as string as WorkspaceId, server, true), ctx))
					?.asked === true;
			/** Who may ask the person for a decision: a piece's session, or the project's conversation (`LEAD`). */
			const asker = async (ctx: Ctx<PiRoamPrincipal>) => {
				const row = await rowOf(ctx);
				if (row === undefined)
					throw invalid("args", "tasks: this session is part of no project's work: ask by Pi's own `ask`");
				return { ...row, crew: await crewOf(row.list, ctx) };
			};
			/** The project's work to do something with it: what the conversation was told before is built on by that. */
			const acting = async (ctx: Ctx<PiRoamPrincipal>) => {
				const at = await crewAt(ctx);
				await at.crew.acted({ session }, ctx);
				return at;
			};
			/** Refused but for the project's conversation; `asked`: and but for what a person's message has it do. */
			const leading = async (asked: boolean, what: string, ctx: Ctx<PiRoamPrincipal>) => {
				const row = await rowOf(ctx);
				if (row?.task !== CONVERSATION) throw invalid("args", `tasks: only a project's own conversation ${what}`);
				if (!asked) return;
				if (!(await isAsked(ctx)))
					throw invalid("args", `tasks: only a person's own message has it ${what}: ask them first`);
			};
			/** The sessions up in the project that are neither its pieces' nor the one asking. */
			const othersIn = (
				workspace: WorkspaceId,
				asking: SessionId,
				tasks: readonly Task[],
				ctx: Ctx<PiRoamPrincipal>,
			) =>
				runtime.value.host.root(async (server) => {
					const children = await (await server.get(Workspace, { workspace })).children.watch(server);
					const { rows } = children.value;
					await children.stop();
					const known = new Set<string | null>([asking, ...tasks.map((task) => task.session)]);
					return rows.flatMap(({ kind, workspace: session, name, presence }) => {
						if (kind !== SessionWorkspace.name || known.has(session) || presence.kind !== "present") return [];
						const { attention, touchedAt } = presence;
						if (attention === "none" && Date.now() - touchedAt > LATELY) return [];
						const state = attention === "needs-you" ? "needs" : attention === "none" ? "idle" : attention;
						return [{ session, name, state, touchedAt } as const];
					});
				}, ctx);
			/** The piece this session does; refused for any other. */
			const own = async (ctx: Ctx<PiRoamPrincipal>) => {
				const row = await rowOf(ctx);
				if (row === undefined || row.task === CONVERSATION)
					throw invalid("args", "tasks: this session does no piece of a project's work");
				return { crew: await crewOf(row.list, ctx), at: { workspace: row.workspace, task: row.task, session } };
			};
			const crewAt = async (ctx: Ctx<PiRoamPrincipal>) => {
				const { list, workspace } = await work(ctx);
				return { crew: await crewOf(list, ctx), workspace, list };
			};
			/** Changes the work through the list itself, as the server. */
			const change = async (does: "remove" | "done", task: number, ctx: Ctx<PiRoamPrincipal>) => {
				const { list, workspace } = await work(ctx);
				await runtime.value.host.root(
					async (server) =>
						void (await (
							await server.get(TasksKind.contract, { workspace, thing: list })
						)[does]!({ task }, server)),
					ctx,
				);
				return null;
			};
			/** What the project's conversation does with the project's sessions, while it is trusted to; to its end, once begun. */
			const managing = async <T>(
				ctx: Ctx<PiRoamPrincipal>,
				does: (at: Project & { readonly crew: Reference<typeof Crew> }, server: Ctx<PiRoamPrincipal>) => Promise<T>,
			): Promise<T> => {
				const row = await rowOf(ctx);
				if (row?.task !== CONVERSATION)
					throw invalid("args", "tasks: only a project's own conversation manages its sessions");
				const { list, workspace: project } = row;
				return byTheRules(
					runtime.value.host.root(async (server) => {
						const held = await server.get(TasksKind.contract, { workspace: project, thing: list });
						const { on, works, why } = await held.trust!({}, server);
						if (!works)
							throw new RuleError(
								on
									? `This conversation can't manage the project: ${why.join(", ")} can write in it without being Admin of the project.`
									: "A person turned off that this conversation manages the project. Ask them, or ask for each thing.",
							);
						const leads = async (one: WorkspaceId, at: Ctx<PiRoamPrincipal>) =>
							(await store.rows.one.page({ session: sessionOf(one) }, 1, at)).items[0]?.task === CONVERSATION;
						const crew = await server.get(Crew, { list });
						return does(
							{
								project,
								known: await crew.see({ workspace: project }, server),
								tasks: held.tasks!.value,
								conversation: held.conversation!.value,
								leads,
								crew,
							},
							server,
						);
					}, BACKGROUND_CONTEXT),
				);
			};
			const say = (at: Project, did: Did["did"], found: Parameters<typeof line>[1]) =>
				note(runtime.value, at.conversation, line(did, found), `did:${crypto.randomUUID()}`);
			return {
				sessions: ({ archived }, ctx) => managing(ctx, (at, server) => manage.sessions(at, archived, server)),
				archive: (given, ctx) =>
					managing(ctx, async (at, server) => {
						const { handled, moved } = await manage.archive(at, given, server);
						say(at, "archived", moved);
						return handled;
					}),
				restore: ({ sessions }, ctx) =>
					managing(ctx, async (at, server) => {
						const { handled, moved } = await manage.restore(at, sessions, server);
						say(at, "restored", moved);
						return handled;
					}),
				rename: (given, ctx) =>
					managing(ctx, async (at, server) => {
						say(at, "renamed", [await manage.renamed(at, given, server)]);
						return null;
					}),
				look: async ({ task = null, session = null }, ctx) => {
					const { crew, workspace } = await crewAt(ctx);
					if (task === null && session === null) throw invalid("args", "tasks: name a `task` or a `session`");
					return byTheRules(crew.look({ workspace, task, session }, ctx));
				},
				tell: async ({ task, session: to, text, when }, ctx) => {
					if (task !== undefined) {
						const { crew, workspace } = await acting(ctx);
						return byTheRules(crew.tell({ workspace, task, text, by: null, when }, ctx));
					}
					if (to === undefined) throw invalid("args", "tasks: name a `task` or a `session`");
					return managing(ctx, async (at, server) => {
						const piece = at.tasks.find((one) => one.session === to);
						// A piece's own way: it is known to work again.
						if (piece !== undefined)
							return at.crew.tell({ workspace: at.project, task: piece.id, text, by: null, when }, server);
						const { found, told } = await manage.say(at, { session: to, text, when }, server);
						say(at, "told", [found]);
						return told;
					});
				},
				stop: async ({ task, session: one }, ctx) => {
					if (one === undefined) {
						if (task === undefined)
							throw invalid("args", "tasks: name a `task`, a `session`, or `task: null` for all");
						const { crew, workspace } = await acting(ctx);
						await byTheRules(crew.stop({ workspace, task }, ctx));
						return { stopped: true };
					}
					return managing(ctx, async (at, server) => {
						const piece = at.tasks.find((each) => each.session === one);
						if (piece !== undefined) await at.crew.stop({ workspace: at.project, task: piece.id }, server);
						const { found, stopped } = await manage.interrupt(at, one, server);
						if (stopped || piece !== undefined) say(at, "stopped", [found]);
						return { stopped: stopped || piece !== undefined };
					});
				},
				isPiece: async (_args, ctx) => ((await rowOf(ctx))?.task ?? CONVERSATION) !== CONVERSATION,
				turn: async ({ call }, ctx) => {
					await own(ctx);
					return runtime.value.host.root(async (server) => {
						const at = await spotOf(session as string as WorkspaceId, server);
						if (at === null) return "";
						const workspace = session as string as WorkspaceId;
						return machines.turn({ workspace, machine: at.machine, session, call }, server);
					}, ctx);
				},
				turnOver: ({ call }, ctx) => machines.over({ session, call }, ctx),
				told: async (_args, ctx) => {
					const row = await rowOf(ctx);
					if (row?.task !== CONVERSATION) return "";
					return runtime.value.host.root(async (server) => {
						const { name } = (await server.get(Workspace, { workspace: row.workspace })).info.value;
						const { settings, tasks, decisions } = await workOf(row.list, server);
						const held = await server.get(TasksKind.contract, { workspace: row.workspace, thing: row.list });
						return guide(name, settings, tasks, await held.trust!({}, server), decisions);
					}, ctx);
				},
				read: async (_args, ctx) => {
					const { crew, workspace, list } = await crewAt(ctx);
					const { tasks } = await workOf(list, ctx);
					const others = await othersIn(workspace, session, tasks, ctx);
					return { ...(await crew.read({ workspace }, ctx)), others };
				},
				start: async ({ pieces, ask }, ctx) => {
					const { crew, workspace, list } = await acting(ctx);
					const begun = await byTheRules(crew.split({ workspace, pieces, ask }, ctx));
					return { list, ...begun };
				},
				change: async (given, ctx) => {
					const { crew, workspace, list } = await acting(ctx);
					// Their yes, given here in words, is as good as the press on Start; nobody else's is.
					const { tasks } = await workOf(list, ctx);
					if (given.begin === true && tasks.find(({ id }) => id === given.task)?.state === "proposed")
						await leading(true, "begin what waits for a yes", ctx);
					return { says: await byTheRules(crew.change({ workspace, ...given }, ctx)) };
				},
				undo: async ({ task }, ctx) => {
					await leading(true, "take a landed piece back", ctx);
					const { crew, workspace } = await acting(ctx);
					// To its end, though the one who asked is gone: half a way back is none.
					return byTheRules(
						runtime.value.host.root((server) => crew.undo({ workspace, task }, server), BACKGROUND_CONTEXT),
					);
				},
				wake: async ({ at, after, why }, ctx) => {
					await leading(false, "sets its wake-ups", ctx);
					const { crew } = await crewAt(ctx);
					return byTheRules(crew.wake({ at: at ?? null, after: after ?? [], why }, ctx));
				},
				take: async ({ session, text }, ctx) => {
					const { crew, workspace, list } = await acting(ctx);
					return { list, ids: [await byTheRules(crew.take({ workspace, session, text }, ctx))] };
				},
				again: async ({ task }, ctx) => {
					const { crew, workspace } = await acting(ctx);
					return byTheRules(crew.again({ workspace, task }, ctx));
				},
				land: async ({ task }, ctx) => {
					const { crew, workspace } = await acting(ctx);
					return { landed: (await byTheRules(crew.land({ workspace, task }, ctx))).kind !== "conflict" };
				},
				remove: ({ task }, ctx) => change("remove", task, ctx),
				done: ({ task }, ctx) => change("done", task, ctx),
				set: async (given, ctx) => {
					const { list, workspace } = await work(ctx);
					await runtime.value.host.root(
						async (server) =>
							void (await (
								await server.get(TasksKind.contract, { workspace, thing: list })
							).set!(given, server)),
						ctx,
					);
					return null;
				},
				shelf: async (_args, ctx) => (await own(ctx)).crew.shelf({ session }, ctx),
				show: async ({ tasks }, ctx) => {
					await leading(false, "shows pictures", ctx);
					const { crew } = await crewAt(ctx);
					return byTheRules(crew.show({ tasks: tasks ?? null }, ctx));
				},
				finish: async ({ note, pictures }, ctx) => {
					const { crew, at } = await own(ctx);
					return crew.finish({ ...at, note, pictures }, ctx);
				},
				need: async (given, ctx) => {
					const { crew, list, workspace, task } = await asker(ctx);
					return { list, decision: await byTheRules(crew.need({ workspace, task, session, ...given }, ctx)) };
				},
				asked: async (given, ctx) => {
					const { crew, workspace } = await asker(ctx);
					return byTheRules(crew.asked({ workspace, session, ...given }, ctx));
				},
				decide: async ({ decision, answer }, ctx) => {
					const { crew, list, workspace, task } = await asker(ctx);
					const { decisions } = await workOf(list, ctx);
					const about = await byTheRules((async () => decisionOf(decisions, decision))());
					if (task !== LEAD && (about.session as string) !== session)
						throw invalid("args", "tasks: that is another session's decision");
					if (!(await isAsked(ctx)))
						throw invalid("args", "tasks: only the person's own message decides it: leave it open");
					return byTheRules(crew.decide({ workspace, decision, text: answer, by: null }, ctx));
				},
				resumed: async (_args, ctx) => {
					const row = await rowOf(ctx);
					if (row === undefined || row.task === CONVERSATION) return null;
					const { crew, at } = await own(ctx);
					return crew.resumed(at, ctx);
				},
				ended: async (given, ctx) => {
					const row = await rowOf(ctx);
					if (row === undefined || row.task === CONVERSATION) return null;
					const { crew, at } = await own(ctx);
					return crew.ended({ ...at, ...given }, ctx);
				},
			};
		},
		{ admit: ({ session }, principal) => constant(isOwn(session, principal) ? IN : OUT) },
	);
});

/** Only the session's own agents. */
const isOwn = (session: SessionId, principal: PiRoamPrincipal) =>
	principal.kind === "worker" && principal.session === session;
const IN = allow({});
const OUT = deny("tasks: only the session itself");
