// What makes a project's work go: begins what can be begun, moves a piece on when its session says how it went, and keeps
// the project's conversation told. One step after another in each project. Server code of this plugin only: it checks no
// caller, and acts as the server.
import {
	arr,
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	type Ctx,
	type FacetHost,
	int,
	invalid,
	method,
	nullable,
	obj,
	PersonId,
	type PiRoamPrincipal,
	reportError,
	SessionId,
	sessionOf,
	str,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { Finished, GivenEntry, NewsEntry, NewTask, type Task, TasksId } from "./contract.ts";
import { line, note } from "./manage.ts";
import { messages } from "./messages.ts";
import { Naming } from "./naming.ts";
import { bringBack, type Found, isAtWork, isOpen, liveIn, putAway, sessionIn } from "./places.ts";
import { tasksPlugin } from "./plugin.ts";
import {
	added,
	changed,
	finished,
	isBig,
	moved,
	noted,
	RuleError,
	STOPPABLE,
	startable,
	taskOf,
	tidied,
	told,
} from "./rules.ts";
import { begun, conflicted, NUDGE, news, taken, whole } from "./said.ts";
import { CONVERSATION, WorkStore } from "./store.ts";
import { Known, type Stored, TasksValue } from "./stored.ts";
import { Worktrees } from "./worktrees.ts";

/** Where the project's work lives: the project itself. */
const At = { workspace: WorkspaceId };
const One = { ...At, task: int() };
const OneOrAll = { ...At, task: nullable(int()) };
/** A step a piece's own session reports. */
const Own = { ...One, session: SessionId };

type Entry = { readonly kind: string; readonly data: unknown };
type Said = { readonly person: PersonId; readonly name: string } | null;

/** What sets a stopped piece going again without a word of its own. */
export const GO_ON = "Go on.";

/** How long news is collected before the conversation hears it, so that what happens together is said once. */
const GATHER = 4_000;

export const Crew = tasksPlugin.local("crew", {
	version: 3,
	params: { list: TasksId },
	members: {
		/** Begins what can be begun. */
		go: method(obj(At)),
		/** Tells the conversation what it has yet to hear, a little later, so that what happens together is said once. */
		hear: method(obj({})),
		talk: method(obj(At), WorkspaceId),
		split: method(obj({ ...At, pieces: arr(NewTask), ask: bool() }), obj({ ids: arr(int()), proposed: bool() })),
		take: method(obj({ ...At, session: WorkspaceId, text: str() }), int()),
		start: method(obj(OneOrAll)),
		stop: method(obj(OneOrAll)),
		/** `by`: the person who says it; left out, the project does. */
		tell: method(obj({ ...One, text: str(), by: nullable(obj({ person: PersonId, name: str() })) })),
		again: method(obj(One)),
		land: method(obj(One), Finished),
		finish: method(obj({ ...Own, note: str() }), Finished),
		need: method(obj({ ...Own, question: str(), options: arr(str()) })),
		resumed: method(obj(Own)),
		ended: method(obj({ ...Own, run: str(), failed: nullable(str()), stopped: bool() })),
		/** Every session the project has or had, as it was last noted. */
		see: method(obj(At), arr(Known)),
		/** How many ends of pieces the conversation has yet to hear of. */
		unheard: method(obj({}), int()),
		/** Archives the sessions of pieces finished a while ago that nobody is at and nothing is left in. Answers them. */
		tidy: method(obj({ ...At, now: int() }), arr(WorkspaceId)),
	},
});

/** Has the conversation hear the news, held until it did: with no page open nothing else holds the project's work. */
function hearOf({ host }: Pick<ServerRuntime, "host">, list: TasksId): void {
	void host
		.root(async (ctx) => void (await (await ctx.get(Crew, { list })).hear({}, ctx)), BACKGROUND_CONTEXT)
		.catch((error: unknown) => reportError("tasks: telling the conversation", error));
}

/** Has the work go on behind the caller's answer, for as long as it takes: whoever asked may be gone by then. */
export function goOn({ host }: Pick<ServerRuntime, "host">, list: TasksId, workspace: WorkspaceId): void {
	void host
		.root(async (ctx) => void (await (await ctx.get(Crew, { list })).go({ workspace }, ctx)), BACKGROUND_CONTEXT)
		.catch((error: unknown) => reportError("tasks: going on", error));
}

export function serveCrew(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Crew, ({ list }, self) => {
		const stored = TasksValue.at(self, list);
		const runtime = self.registry(ServerRuntime);
		const things = self.get(Things, {});
		const worktrees = self.get(Worktrees, {});
		const store = self.get(WorkStore, {});
		let last: Promise<unknown> = Promise.resolve();
		const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
			const turn = last.then(run);
			last = turn.catch(() => undefined);
			return turn;
		};
		const asServer = <T>(run: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>, context: Context) =>
			runtime.value.host.root(run, context);
		const now = () => stored.value.value;
		const update = (change: (tasks: readonly Task[]) => Task[], ctx: Ctx<PiRoamPrincipal>) =>
			stored.update((value: Stored) => ({ ...value, tasks: change(value.tasks) }), ctx);
		/** The piece, while `session` is the one doing it. */
		const mine = (id: number, session: SessionId): Task | undefined =>
			now().tasks.find((task) => task.id === id && task.session === session);
		const sessionOfTask = (id: number): WorkspaceId => {
			const { session } = taskOf(now().tasks, id);
			if (session === null) throw invalid("args", "tasks", { message: messages.message("noSession") });
			return session;
		};

		const tell = (
			session: WorkspaceId,
			text: string,
			id: string,
			context: Context,
			{ entry, by = null }: { readonly entry?: Entry; readonly by?: Said } = {},
		) =>
			asServer(
				async (ctx) =>
					(await ctx.get(SessionControl, { session: sessionOf(session) })).send(
						{
							text,
							author:
								by === null
									? { kind: "plugin", plugin: tasksPlugin.name, name: "Project" }
									: { kind: "person", ...by },
							requestId: id,
							whenBusy: "followUp",
							...(entry === undefined ? {} : { entry }),
						},
						ctx,
					),
				context,
			);
		const isLive = async (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
			(await things.archivedOf({ workspaces: [session] }, ctx))[0]?.archived === false;
		/** A finished piece's session is in the Archive after a while: a word to it brings it back. */
		const awake = async (workspace: WorkspaceId, session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
			if (await isLive(session, ctx)) return;
			// One put away before the project kept a register is right in the project, as every piece's is.
			const known = [...now().known, { session, name: "", parent: workspace, at: 0 }];
			await asServer((server) => bringBack(known, session, server), ctx);
		};
		/** Notes which sessions the project has, so that one put in the Archive later is still known. */
		const see = async (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
			const live = await asServer((server) => liveIn(workspace, now().tasks, server), ctx);
			const known = noted(
				now().known,
				live.map(({ session, name, parent, at }) => ({ session, name, parent, at })),
			);
			if (known !== now().known) await stored.update((value: Stored) => ({ ...value, known }), ctx);
			return known;
		};
		/** Whether nobody is at `session` and nothing of its work is left in it. */
		const isAlone = (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
			asServer(async (server) => {
				if ((await isAtWork(session, server)) || (await isOpen(session, server))) return false;
				const { dirty, ahead } = await worktrees.standing({ session: sessionOf(session) }, server);
				return dirty === 0 && ahead === 0;
			}, ctx).catch((error: unknown) => {
				reportError(`tasks: looking at ${session}`, error);
				return false;
			});

		/** Sees that the conversation is called as its project is. */
		const named = (workspace: WorkspaceId, conversation: WorkspaceId, context: Context) =>
			asServer(async (ctx) => (await ctx.get(Naming, {})).see({ workspace, conversation }, ctx), context);

		/** Notes that the conversation should hear of piece `id`, and sees that it does. */
		const report = async (id: number, ctx: Ctx<PiRoamPrincipal>) => {
			await stored.update(
				(value: Stored) => ({ ...value, unheard: [...value.unheard.filter((one) => one !== id), id] }),
				ctx,
			);
			hearOf(runtime.value, list);
		};
		let gathering = false;
		const hear = async (ctx: Ctx<PiRoamPrincipal>) => {
			const { conversation, unheard, tasks } = now();
			// Kept until there is someone to hear it.
			if (conversation === null) return;
			const about = tasks.filter(
				({ id, state }) => unheard.includes(id) && (state === "done" || state === "review" || state === "needs"),
			);
			if (about.length > 0 && (await isLive(conversation, ctx))) {
				const lines = about.map(({ title, state, session }) => ({
					title,
					what: state === "needs" ? "needs" : "done",
					...(session === null ? {} : { session }),
				}));
				// The same news after a crash is the same message: heard once.
				const id = `news:${about.map((task) => `${task.id}-${task.at}`).join(":")}`;
				await tell(conversation, news(about), id.slice(0, 200), ctx, {
					entry: { kind: NewsEntry.kind, data: { lines } },
				});
			}
			await stored.update(
				(value: Stored) => ({ ...value, unheard: value.unheard.filter((id) => !unheard.includes(id)) }),
				ctx,
			);
		};

		const makeSession = async (workspace: WorkspaceId, name: string, ctx: Ctx<PiRoamPrincipal>) => {
			const { model } = await asServer((server) => nearestDefaults(workspace, server), ctx);
			if (model === null) throw invalid("args", "tasks: no model", { message: messages.message("noModel") });
			const by = { kind: "plugin", plugin: tasksPlugin.name } as const;
			const made = await asServer(
				(server) => makeWorkspace(things, SessionWorkspace, { workspace, name, input: {}, by }, server),
				ctx,
			);
			return made.workspace;
		};

		const begin = async (task: Task, workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
			const session = await makeSession(workspace, task.title, ctx);
			// Known before anything of it runs: what it says finds its piece, and a crash here begins no second one.
			await store.put({ session: sessionOf(session), list, workspace, task: task.id }, ctx);
			await update(
				(tasks) => changed(tasks, task.id, { state: "working", session, note: "", options: [], at: Date.now() }),
				ctx,
			);
			const { made: copy } = await worktrees.begin({ session: sessionOf(session) }, ctx);
			await tell(session, begun(task, { copy, settings: now().settings }), `begin:${session}`, ctx, {
				entry: { kind: GivenEntry.kind, data: { title: task.title, brief: whole(task) } },
			});
		};
		const go = async (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
			for (;;) {
				const [task] = startable(now().tasks, now().settings);
				if (task === undefined) return;
				try {
					await begin(task, workspace, ctx);
				} catch (error) {
					reportError(`tasks: beginning ${task.id}`, error);
					const why = error instanceof Error ? error.message : String(error);
					await update((tasks) => moved(tasks, task.id, "needs", `It couldn't be begun: ${why}`, Date.now()), ctx);
				}
			}
		};
		const landing = async (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<Finished> => {
			const landed = await worktrees.land({ session: sessionOf(session) }, ctx);
			if (landed.kind === "conflict") return { kind: "conflict", files: [...landed.files] };
			return landed.kind === "nothing" ? { kind: "kept" } : { kind: "landed", commits: landed.commits };
		};
		/** The pieces `task` names, or every one in one of `states`. */
		const chosen = (task: number | null, states: readonly Task["state"][]): Task[] =>
			task === null
				? now().tasks.filter(({ state }) => states.includes(state))
				: [taskOf(now().tasks, task)].filter(({ state }) => states.includes(state));

		return {
			go: ({ workspace }, ctx) =>
				inTurn(async () => {
					const { conversation } = now();
					if (conversation !== null && (await isLive(conversation, ctx)))
						await named(workspace, conversation, ctx);
					await go(workspace, ctx);
					if (now().unheard.length > 0 && now().conversation !== null) hearOf(runtime.value, list);
					return null;
				}),
			hear: async (_args, ctx) => {
				if (gathering) return null;
				gathering = true;
				try {
					await new Promise((resolve) => setTimeout(resolve, GATHER));
				} finally {
					gathering = false;
				}
				return inTurn(async () => {
					await hear(ctx);
					return null;
				});
			},
			talk: ({ workspace }, ctx) =>
				inTurn(async () => {
					const { conversation } = now();
					if (conversation !== null && (await isLive(conversation, ctx))) {
						await named(workspace, conversation, ctx);
						return conversation;
					}
					const { name } = await asServer(
						async (server) => (await server.get(Workspace, { workspace })).info.value,
						ctx,
					);
					const session = await makeSession(workspace, name, ctx);
					await named(workspace, session, ctx);
					await store.put({ session: sessionOf(session), list, workspace, task: CONVERSATION }, ctx);
					await stored.update((value: Stored) => ({ ...value, conversation: session }), ctx);
					if (now().unheard.length > 0) hearOf(runtime.value, list);
					return session;
				}),
			split: ({ workspace, pieces, ask }, ctx) =>
				inTurn(async () => {
					const proposed = isBig(pieces.length, ask, now().settings);
					let ids: number[] = [];
					await update((tasks) => {
						const next = added(tasks, pieces, Date.now(), proposed ? "proposed" : "waiting");
						ids = next.ids;
						return next.tasks;
					}, ctx);
					if (!proposed) goOn(runtime.value, list, workspace);
					return { ids, proposed };
				}),
			take: ({ workspace, session, text }, ctx) =>
				inTurn(async () => {
					const { name, parent } = await asServer(
						async (server) => (await server.get(Workspace, { workspace: session })).info.value,
						ctx,
					);
					const { tasks, conversation, settings } = now();
					if (parent !== workspace || session === conversation)
						throw new RuleError("That is no session of this project someone began on their own.");
					if (tasks.some((task) => task.session === session))
						throw new RuleError("That session does a piece already: use `tell`.");
					if (await asServer((server) => isAtWork(session, server), ctx))
						throw new RuleError(
							"That session is at work. Say something to it, or go on with it once it is done.",
						);
					// From here on it works as a piece does, in a copy of its own. What it left uncommitted stays where it is.
					const { made: copy } = await worktrees
						.begin({ session: sessionOf(session) }, ctx)
						.catch((error: unknown) => {
							reportError(`tasks: a copy for ${session}`, error);
							return { made: false };
						});
					const at = Date.now();
					let id = 0;
					await update((all) => {
						const next = added(all, [{ title: name, brief: text }], at);
						id = next.ids[0] as number;
						return changed(next.tasks, id, { state: "working", session, at });
					}, ctx);
					await store.put({ session: sessionOf(session), list, workspace, task: id }, ctx);
					await tell(session, taken(text, { copy, settings }), `take:${id}:${session}`, ctx, {
						entry: { kind: GivenEntry.kind, data: { title: name, brief: text } },
					});
					return id;
				}),
			start: ({ workspace, task }, ctx) =>
				inTurn(async () => {
					const at = Date.now();
					const ids = chosen(task, ["proposed"]).map(({ id }) => id);
					await update((tasks) => ids.reduce((all, id) => moved(all, id, "waiting", "", at), [...tasks]), ctx);
					goOn(runtime.value, list, workspace);
					return null;
				}),
			stop: ({ task }, ctx) =>
				inTurn(async () => {
					const at = Date.now();
					const those = chosen(task, STOPPABLE);
					// Stopped here first: what their sessions then say of their end changes nothing.
					await update(
						(tasks) => those.reduce((all, { id }) => moved(all, id, "stopped", "", at), [...tasks]),
						ctx,
					);
					await Promise.all(
						those.map(async ({ session, state }) => {
							if (session === null || state !== "working") return;
							await asServer(
								async (server) =>
									void (await (
										await server.get(SessionControl, { session: sessionOf(session) })
									).stop({}, server)),
								ctx,
							);
						}),
					);
					return null;
				}),
			tell: ({ workspace, task: id, text, by }, ctx) =>
				inTurn(async () => {
					const { session, state } = taskOf(now().tasks, id);
					if (session === null) {
						// Its session gets the words as it begins. A yes it waits for is still the person's to give.
						const waits = state === "waiting" || state === "proposed";
						await update((tasks) => {
							const kept = text === GO_ON ? [...tasks] : told(tasks, id, { text, by: by?.name ?? "" });
							return waits ? kept : moved(kept, id, "waiting", "", Date.now());
						}, ctx);
					} else {
						await awake(workspace, session, ctx);
						await tell(session, text, `tell:${crypto.randomUUID()}`, ctx, { by });
						await update((tasks) => moved(tasks, id, "working", "", Date.now()), ctx);
					}
					goOn(runtime.value, list, workspace);
					return null;
				}),
			unheard: async () => now().unheard.length,
			see: ({ workspace }, ctx) => inTurn(() => see(workspace, ctx)),
			tidy: ({ workspace, now: at }, ctx) =>
				inTurn(async () => {
					await see(workspace, ctx);
					const waiting = finished(now());
					if (waiting.length === 0 && now().away.length === 0) return [];
					const archived = await things.archivedOf({ workspaces: waiting.map(({ session }) => session) }, ctx);
					const live = new Set<string>(archived.filter((one) => !one.archived).map((one) => one.workspace));
					const alone = new Set<string>();
					for (const { session } of waiting)
						if (live.has(session) && (await isAlone(session, ctx))) alone.add(session);
					const { away, due } = tidied(now(), waiting, { live, alone, now: at });
					const gone: Found[] = [];
					for (const session of due)
						await asServer(async (server) => {
							const found = await sessionIn(workspace, session, server);
							await putAway(found, server);
							gone.push(found);
						}, ctx).catch((error: unknown) => reportError(`tasks: putting ${session} away`, error));
					const went = new Set<string>(gone.map(({ session }) => session));
					const next = away.map((one) =>
						one.put && due.includes(one.session) ? { ...one, put: went.has(one.session) } : one,
					);
					if (JSON.stringify(next) !== JSON.stringify(now().away))
						await stored.update((value: Stored) => ({ ...value, away: next }), ctx);
					note(runtime.value, now().conversation, line("archived", gone, true), `finished:${at}:${gone.length}`);
					return gone.map(({ session }) => session);
				}),
			again: ({ workspace, task }, ctx) =>
				inTurn(async () => {
					await update(
						(tasks) =>
							changed(tasks, task, {
								state: "waiting",
								session: null,
								note: "",
								options: [],
								at: Date.now(),
								worked: 0,
							}),
						ctx,
					);
					goOn(runtime.value, list, workspace);
					return null;
				}),
			land: ({ workspace, task: id }, ctx) =>
				inTurn(async () => {
					const session = sessionOfTask(id);
					const { note } = taskOf(now().tasks, id);
					const landed = await landing(session, ctx);
					if (landed.kind === "conflict") {
						await tell(session, conflicted(landed.files), `conflict:${crypto.randomUUID()}`, ctx);
						await update((tasks) => moved(tasks, id, "working", "", Date.now()), ctx);
						return landed;
					}
					await update((tasks) => moved(tasks, id, "done", note, Date.now()), ctx);
					goOn(runtime.value, list, workspace);
					return landed;
				}),
			finish: ({ workspace, task: id, session, note }, ctx) =>
				inTurn(async () => {
					if (mine(id, session) === undefined) return { kind: "kept" };
					const { lands } = now().settings;
					const landed: Finished = lands ? await landing(session, ctx) : { kind: "kept" };
					if (landed.kind === "conflict") return landed;
					await update((tasks) => moved(tasks, id, lands ? "done" : "review", note, Date.now()), ctx);
					await report(id, ctx);
					// The answer goes first: its session's turn ends while the next ones begin.
					goOn(runtime.value, list, workspace);
					return landed;
				}),
			need: ({ workspace, task: id, session, question, options }, ctx) =>
				inTurn(async () => {
					if (mine(id, session) === undefined) return null;
					await update(
						(tasks) =>
							changed(tasks, id, { state: "needs", note: question, options: [...options], at: Date.now() }),
						ctx,
					);
					await report(id, ctx);
					goOn(runtime.value, list, workspace);
					return null;
				}),
			resumed: ({ task: id, session }, ctx) =>
				inTurn(async () => {
					const state = mine(id, session)?.state;
					if (state === "needs" || state === "stopped")
						await update((tasks) => moved(tasks, id, "working", "", Date.now()), ctx);
					return null;
				}),
			ended: ({ workspace, task: id, session, run, failed, stopped }, ctx) =>
				inTurn(async () => {
					if (mine(id, session)?.state !== "working") return null;
					if (stopped) {
						await update((tasks) => moved(tasks, id, "stopped", "", Date.now()), ctx);
						goOn(runtime.value, list, workspace);
						return null;
					}
					if (failed === null && !now().nudged.includes(session)) {
						await stored.update(
							(value: Stored) => ({ ...value, nudged: [...value.nudged, session].slice(-300) }),
							ctx,
						);
						await tell(session, NUDGE, `nudge:${run}`, ctx);
						return null;
					}
					const why = failed === null ? "It stopped without saying how it went. Look into its session." : failed;
					await update((tasks) => moved(tasks, id, "needs", why, Date.now()), ctx);
					await report(id, ctx);
					goOn(runtime.value, list, workspace);
					return null;
				}),
		};
	});
}
