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
	type SessionId,
	sessionOf,
	ThingsList,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, serveSelections, thingServer } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { Conversations, type Did, type Settings, type Task, type TasksId, TasksKind, Work } from "./contract.ts";
import { Crew, GO_ON, goOn, serveCrew } from "./crew.ts";
import * as manage from "./manage.ts";
import { line, note, type Project } from "./manage.ts";
import { messages } from "./messages.ts";
import { serveNaming } from "./naming.ts";
import { serveProjects } from "./projects.ts";
import { moved, RuleError, without } from "./rules.ts";
import { leading } from "./said.ts";
import { AwakeInProject } from "./sessions.ts";
import { CONVERSATION, serveStore, WorkStore } from "./store.ts";
import { type Stored, TasksValue } from "./stored.ts";
import { serveTidy } from "./tidy.ts";
import { trustOf } from "./trust.ts";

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

/** The settings as a page of before knows them. */
const SET_AS_IT_IS = { set: { args: (given: Partial<Omit<Settings, "archives">>) => given } };
const withoutArchives = ({ archives: _archives, ...settings }: Settings) => settings;

/** The person who calls, whose words they are. */
const personOf = ({ principal }: Ctx<PiRoamPrincipal>) =>
	principal?.kind === "person" ? { person: principal.person, name: principal.name } : null;

export default defineFacet((host) => {
	serveStore(host);
	serveCrew(host);
	serveNaming(host);
	serveProjects(host);
	serveTidy(host);
	serveSelections(host, [AwakeInProject]);
	thingServer(host, TasksKind, {
		values: [TasksValue],
		// A page of before reads on until it reloads with the plugin.
		accepts: {
			1: {
				state: { tasks: () => [], settings: ({ atOnce, lands }) => ({ running: true, atOnce, lands }) },
				methods: {
					set: { args: ({ atOnce, lands }) => ({ atOnce, lands }) },
					add: "refuse",
					plan: "refuse",
					change: "refuse",
				},
			},
			2: {
				state: {
					tasks: (tasks) => tasks.map(({ worked: _worked, said: _said, ...task }) => task),
					settings: withoutArchives,
				},
				methods: SET_AS_IT_IS,
			},
			3: {
				state: { tasks: (tasks) => tasks.map(({ said: _said, ...task }) => task), settings: withoutArchives },
				methods: SET_AS_IT_IS,
			},
			4: { state: { settings: withoutArchives }, methods: SET_AS_IT_IS },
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
				trust: (_args, ctx) => trust(ctx),
				setTrusted: async ({ on }, ctx) => {
					await stored.update((now: Stored) => ({ ...now, trusted: on }), ctx);
					return trust(ctx);
				},
				talk: (_args, ctx) => crew.talk({ workspace }, ctx),
				start: async ({ task }, ctx) => {
					await byTheRules(crew.start({ workspace, task }, ctx));
					return {};
				},
				stop: async ({ task }, ctx) => {
					await byTheRules(crew.stop({ workspace, task }, ctx));
					return {};
				},
				goOn: async ({ task }, ctx) => {
					await byTheRules(crew.tell({ workspace, task, text: GO_ON, by: personOf(ctx) }, ctx));
					return {};
				},
				remove: ({ task }, ctx) => change((now) => ({ ...now, tasks: without(now.tasks, task) }), ctx),
				set: (given, ctx) => change((now) => ({ ...now, settings: { ...now.settings, ...given } }), ctx),
				answer: ({ task, text }, ctx) => byTheRules(crew.tell({ workspace, task, text, by: personOf(ctx) }, ctx)),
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
					return { settings: held.settings!.value, tasks: [...held.tasks!.value] };
				}, ctx);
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
				answers: (given, ctx) => managing(ctx, (at, server) => manage.answers(at, given, server)),
				say: ({ session: to, text }, ctx) =>
					managing(ctx, async (at, server) => {
						const piece = at.tasks.find((task) => task.session === to);
						// A piece's own way: it is known to work again.
						if (piece !== undefined)
							await at.crew.tell({ workspace: at.project, task: piece.id, text, by: null }, server);
						else say(at, "told", [await manage.say(at, { session: to, text }, server)]);
						return null;
					}),
				interrupt: ({ session: one }, ctx) =>
					managing(ctx, async (at, server) => {
						const piece = at.tasks.find((task) => task.session === one);
						if (piece !== undefined) await at.crew.stop({ workspace: at.project, task: piece.id }, server);
						const { found, stopped } = await manage.interrupt(at, one, server);
						if (stopped || piece !== undefined) say(at, "stopped", [found]);
						return { stopped: stopped || piece !== undefined };
					}),
				told: async (_args, ctx) => {
					const row = await rowOf(ctx);
					if (row?.task !== CONVERSATION) return "";
					return runtime.value.host.root(async (server) => {
						const { name } = (await server.get(Workspace, { workspace: row.workspace })).info.value;
						const { settings, tasks } = await workOf(row.list, server);
						const held = await server.get(TasksKind.contract, { workspace: row.workspace, thing: row.list });
						return leading(name, settings, tasks, await held.trust!({}, server));
					}, ctx);
				},
				read: async (_args, ctx) => {
					const { list, workspace } = await work(ctx);
					const now = await workOf(list, ctx);
					return { ...now, others: await othersIn(workspace, session, now.tasks, ctx) };
				},
				start: async ({ pieces, ask }, ctx) => {
					const { crew, workspace, list } = await crewAt(ctx);
					return { list, ...(await byTheRules(crew.split({ workspace, pieces, ask }, ctx))) };
				},
				take: async ({ session, text }, ctx) => {
					const { crew, workspace, list } = await crewAt(ctx);
					return { list, ids: [await byTheRules(crew.take({ workspace, session, text }, ctx))] };
				},
				tell: async ({ task, text }, ctx) => {
					const { crew, workspace } = await crewAt(ctx);
					return byTheRules(crew.tell({ workspace, task, text, by: null }, ctx));
				},
				stop: async ({ task }, ctx) => {
					const { crew, workspace } = await crewAt(ctx);
					return byTheRules(crew.stop({ workspace, task }, ctx));
				},
				again: async ({ task }, ctx) => {
					const { crew, workspace } = await crewAt(ctx);
					return byTheRules(crew.again({ workspace, task }, ctx));
				},
				land: async ({ task }, ctx) => {
					const { crew, workspace } = await crewAt(ctx);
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
				finish: async ({ note }, ctx) => {
					const { crew, at } = await own(ctx);
					return crew.finish({ ...at, note }, ctx);
				},
				need: async ({ question, options }, ctx) => {
					const { crew, at } = await own(ctx);
					return crew.need({ ...at, question, options }, ctx);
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
