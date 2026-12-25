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
	oneOf,
	PersonId,
	type PiRoamPrincipal,
	reportError,
	SessionId,
	sessionOf,
	str,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { makeWorkspace, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { Asked } from "./asked.ts";
import { askerOf } from "./asker.ts";
import { checksOf } from "./checks.ts";
import { TasksId } from "./contract.ts";
import {
	asked,
	canChange,
	decisionOf,
	gone,
	isOpen as isAsked,
	kept as keptOf,
	LEAD,
	openOf,
	withChange,
} from "./decisions.ts";
import { delivered } from "./deliver.ts";
import { DecidedEntry, GivenEntry, type News, NewsEntry, ToldEntry, WokeEntry } from "./entries.ts";
import { machineLine, type Pace } from "./load.ts";
import { Machines, type Stands } from "./machine.ts";
import { line, note } from "./manage.ts";
import { messages } from "./messages.ts";
import { Naming } from "./naming.ts";
import { bringBack, type Found, isAtWork, isOpen, liveIn, putAway, rename, sessionIn } from "./places.ts";
import { tasksPlugin } from "./plugin.ts";
import { filesOf, isOver as isPast, isShelved, toShow } from "./proof.ts";
import { dollars, LATE, long, netDue, pieceSays, type Sign, usualOf, worthALook } from "./report.ts";
import { headOf, made, printOf, revert, touched, uncommitted } from "./repository.ts";
import {
	added,
	ahead,
	changed,
	chosenModel,
	finished,
	isBig,
	isRunaway,
	moved,
	noted,
	RUNAWAY,
	RuleError,
	STOPPABLE,
	startable,
	taskOf,
	tidied,
	told,
	workedOn,
} from "./rules.ts";
import { agreed, begun, conflicted, decided, NUDGE, news, runaway, taken, undoing, whole, woken } from "./said.ts";
import { Change, type Decision, Kept, Later, NewTask, Shown, type Task } from "./shapes.ts";
import { type Seeing, seen } from "./sight.ts";
import { CONVERSATION, WorkStore } from "./store.ts";
import { Known, onShelf, type Stored, TasksValue, type Watch } from "./stored.ts";
import { machineOf, reached, setModel, spotOf } from "./where.ts";
import { Finished, PiecesNow, Seen, Told, When } from "./work.ts";
import { Worktrees } from "./worktrees.ts";

/** Where the project's work lives: the project itself. */
const At = { workspace: WorkspaceId };
const One = { ...At, task: int() };
const OneOrAll = { ...At, task: nullable(int()) };
/** A step a piece's own session reports. */
const Own = { ...One, session: SessionId };

type Entry = { readonly kind: string; readonly data: unknown };
type Said = { readonly person: PersonId; readonly name: string } | null;

const By = nullable(obj({ person: PersonId, name: str() }));

/** What sets a stopped piece going again without a word of its own. */
export const GO_ON = "Go on.";

/** How long news is collected before the conversation hears it, so that what happens together is said once. */
const GATHER = Number(process.env.TASKS_GATHER_MS ?? 20_000);
/** A question or a failure waits only this long for others. */
const GATHER_ASKED = Math.min(GATHER, 4_000);
/** While the conversation is at work its news waits, at most this long (ms): one answer for all of it. */
const GATHER_MOST = 5 * 60_000;

/** How many may begin without a word from a person; a test has no time for as many. */
const MOST = Number(process.env.TASKS_RUNAWAY ?? RUNAWAY);

/** A run's name that isn't one: a talk with a person that they left. */
const QUIET_NOW = "left:";

/** Away for this long, a person comes back to it (ms). */
const AWAY = 10 * 60_000;

/** How many done are read at once, but for those since the person was last here. */
const DONE_READ = 10;

/** A piece's agent that is at nothing for this long, with nothing said of it, ended while nobody heard (ms). */
const LOST = 90_000;

export const Crew = tasksPlugin.local("crew", {
	version: 6,
	params: { list: TasksId },
	members: {
		/** Begins what can be begun. */
		go: method(obj(At)),
		/** Tells the conversation what it has yet to hear, a little later, so that what happens together is said once. */
		hear: method(obj({})),
		/** The project's conversation, made with `model` where there is none (`null`: the project's own). */
		talk: method(obj({ ...At, model: nullable(ModelChoice) }), WorkspaceId),
		split: method(
			obj({ ...At, pieces: arr(NewTask), ask: bool() }),
			obj({ ids: arr(int()), proposed: bool(), waits: str() }),
		),
		take: method(obj({ ...At, session: WorkspaceId, text: str() }), int()),
		start: method(obj(OneOrAll)),
		stop: method(obj(OneOrAll)),
		/** `by`: the person who says it; left out, the project does. */
		tell: method(obj({ ...One, text: str(), by: By, when: When }), Told),
		change: method(obj({ ...One, ...Change }), str()),
		again: method(obj(One)),
		land: method(obj(One), Finished),
		/** Takes what landed of a piece back, by a piece of its own: its number, and whether that is done already. */
		undo: method(obj(One), obj({ task: int(), done: bool() })),
		finish: method(obj({ ...Own, note: str(), pictures: arr(Kept) }), Finished),
		/** Where what piece sessions show of their work is kept: the conversation's uploads, else the session's own. */
		shelf: method(obj({ session: SessionId }), WorkspaceId),
		/** What the chat shows of these pieces, or (`null`) of the newest pictures there are. */
		show: method(obj({ tasks: nullable(arr(int())) }), arr(Shown)),
		/** Notes a question of piece `task`, or of the conversation (`LEAD`): its number. */
		need: method(obj({ ...Own, question: str(), options: arr(str()), because: str(), unanswered: str() }), int()),
		/** Pi's request for it stands: it is asked from here on. `""`: it couldn't be made. */
		asked: method(obj({ ...At, decision: int(), session: SessionId, request: str() })),
		/** An answer, or another one. `by`: who pressed it; `null`: the conversation heard it in words. */
		decide: method(obj({ ...At, decision: int(), text: str(), by: By })),
		/** Its request was settled, here or in the Inbox. */
		settled: method(obj({ ...At, decision: int(), how: oneOf("answered", "left", "closed"), text: str(), by: By })),
		/** What the person writes next is about it. */
		other: method(obj({ decision: int() })),
		/** The conversation did something: what it was told before is built on. */
		acted: method(obj({ session: SessionId })),
		/** The entry of its card in `session`, `0`: none. */
		find: method(obj({ decision: int(), session: WorkspaceId }), int()),
		resumed: method(obj(Own)),
		ended: method(obj({ ...Own, run: str(), failed: nullable(str()), stopped: bool() })),
		/** Every session the project has or had, as it was last noted. */
		see: method(obj(At), arr(Known)),
		/** How many ends of pieces the conversation has yet to hear of. */
		unheard: method(obj({}), int()),
		/** Archives the sessions of pieces finished a while ago that nobody is at and nothing is left in. Answers them. */
		tidy: method(obj({ ...At, now: int() }), arr(WorkspaceId)),
		/** Looks after it all: what is due, what may begin, whose session waits for something or fell silent. */
		tick: method(obj({ ...At, now: int() })),
		wake: method(
			obj({ at: nullable(int()), after: arr(int()), why: str() }),
			obj({ next: int(), later: arr(Later) }),
		),
		read: method(obj(At), PiecesNow),
		look: method(obj({ ...At, task: nullable(int()), session: nullable(WorkspaceId) }), Seen),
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
		const machines = self.get(Machines, {});
		const requests = self.get(Asked, {});
		const keep = self.registry(MachineConnections);
		/** The last sign of life of each piece at work, by its number. */
		const signs = new Map<number, Sign>();
		/** The pieces whose last round a person had in their session. */
		const talked = new Set<number>();
		/** What a piece with an open question said to the conversation meanwhile, by its number. */
		const saidMeanwhile = new Map<number, string>();
		/** Pi's own requests the person was told of. */
		const requested = new Set<string>();
		/** When what is too old was last cleared away. */
		let swept = 0;
		/** Finished sessions that stay, with what is left in them. */
		const left = new Map<string, string>();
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
		const watching = (change: Partial<Watch>, ctx: Ctx<PiRoamPrincipal>) =>
			stored.update((value: Stored) => ({ ...value, watch: { ...value.watch, ...change } }), ctx);
		/** A person had a word or a press about the work. */
		const heard = (ctx: Ctx<PiRoamPrincipal>) => watching({ heard: Date.now(), begun: [] }, ctx);
		/** The piece, while `session` is the one doing it. */
		const mine = (id: number, session: SessionId): Task | undefined =>
			now().tasks.find((task) => task.id === id && task.session === session);
		const shelfOf = (session: SessionId): WorkspaceId => now().conversation ?? (session as string as WorkspaceId);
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
			{
				entry,
				by = null,
				whenBusy = "followUp",
			}: { readonly entry?: Entry; readonly by?: Said; readonly whenBusy?: "steer" | "followUp" } = {},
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
							whenBusy,
							// What isn't a person's is for the agent to read: its chat doesn't show it.
							...(entry !== undefined
								? { entry }
								: by === null
									? { entry: { kind: ToldEntry.kind, data: { text: text.slice(0, 4_000) } } }
									: {}),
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
		const seeing = async (
			session: WorkspaceId | null,
			ctx: Ctx<PiRoamPrincipal>,
			person = false,
		): Promise<Seeing | undefined> =>
			session === null ? undefined : asServer((server) => seen(session, server, person), ctx);
		/** The folder and the machine `session` works on; `undefined` where they can't be reached. */
		const spot = (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
			asServer(async (server) => {
				const at = await spotOf(session, server);
				if (at === null) return undefined;
				const host = await reached({ things, keep: keep.value }, session, at.machine, server);
				return host === undefined ? undefined : { host, env: host.env, folder: at.folder, machine: at.machine };
			}, ctx).catch((error: unknown) => {
				reportError(`tasks: reaching ${session}`, error);
				return undefined;
			});
		/** How the machine stands that new pieces of the project begin on; `undefined` where nothing names one. */
		const ground = (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<Stands | undefined> =>
			asServer(async (server) => {
				const machine = await machineOf(workspace, server);
				return machine === null ? undefined : machines.look({ workspace, machine }, server);
			}, ctx).catch((error: unknown) => {
				reportError("tasks: how busy the machine is", error);
				return undefined;
			});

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
		/** Lets go of finished pieces' sessions that were deleted for good: nothing leads to one any more. */
		const forget = async (ctx: Ctx<PiRoamPrincipal>) => {
			const done = now().tasks.flatMap(({ state, session }) =>
				state === "done" && session !== null ? [session] : [],
			);
			if (done.length === 0) return;
			// Those of no workspace are left out of the answer.
			const there = new Set<string>(
				(await things.archivedOf({ workspaces: done }, ctx)).map(({ workspace }) => workspace),
			);
			const gone = new Set<string | null>(done.filter((session) => !there.has(session)));
			if (gone.size > 0)
				await update(
					(tasks) =>
						tasks.map((task) =>
							task.state === "done" && gone.has(task.session) ? { ...task, session: null } : task,
						),
					ctx,
				);
		};
		/** Whether something is in `session`'s copy that would be left behind with it. */
		const hasWork = (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
			asServer(async (server) => {
				const { dirty, ahead } = await worktrees.standing({ session: sessionOf(session) }, server);
				return dirty > 0 || ahead > 0;
			}, ctx).catch(() => true);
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
			const { conversation, unheard, tasks, later } = now();
			// Kept until there is someone to hear it.
			if (conversation === null) return;
			const due = later.filter((one) => isOver(one, tasks));
			const about = tasks.filter(
				({ id, state }) => unheard.includes(id) && (state === "done" || state === "review" || state === "needs"),
			);
			/** The questions it has no card of yet, and those who wait with one it has. */
			const fresh = openOf(now().decisions).filter(({ told }) => !told);
			const freshOf = (id: number) => fresh.filter(({ task }) => task === id);
			if (about.length + due.length > 0 && (await isLive(conversation, ctx))) {
				const lines = about.flatMap(
					({ id, title, state, session, trouble, request, at }): News["lines"][number][] => {
						const line = {
							title,
							task: id,
							at,
							what: state !== "needs" ? "done" : trouble === "" || trouble === "talks" ? "needs" : trouble,
							...(session === null ? {} : { session }),
							...(request === "" ? {} : { request }),
						} as const;
						// Each question is a card of its own.
						return line.what === "needs" && trouble === ""
							? freshOf(id).map(({ at, request }) => ({
									...line,
									at,
									...(request === "" ? {} : ({ what: "asks", request } as const)),
								}))
							: [line];
					},
				);
				// The same news after a crash is the same message: heard once.
				const id = `news:${about.map((task) => `${task.id}-${task.at}`).join(":")}:${due.map(({ after }) => after.join("-")).join(":")}`;
				const text = [
					...(about.length > 0
						? [news(about, { talked, decisions: openOf(now().decisions), said: saidMeanwhile })]
						: []),
					...due.map(({ text }) => agreed(text)),
				].join("\n\n");
				await tell(conversation, text, id.slice(0, 200), ctx, {
					entry: { kind: NewsEntry.kind, data: { list, lines } },
				});
				for (const { id } of about) saidMeanwhile.delete(id);
				const shown = new Set(about.flatMap(({ id }) => freshOf(id)).map(({ id }) => id));
				if (shown.size > 0)
					await onDecisions((all) => all.map((one) => (shown.has(one.id) ? { ...one, told: true } : one)), ctx);
			}
			await stored.update(
				(value: Stored) => ({
					...value,
					unheard: value.unheard.filter((id) => !unheard.includes(id)),
					later: value.later.filter((one) => !due.some((other) => same(one, other))),
				}),
				ctx,
			);
		};

		const makeSession = async (
			workspace: WorkspaceId,
			name: string,
			ctx: Ctx<PiRoamPrincipal>,
			chosen: Task["model"] = null,
		) => {
			const { model } = await asServer((server) => nearestDefaults(workspace, server), ctx);
			if (model === null && chosen === null)
				throw invalid("args", "tasks: no model", { message: messages.message("noModel") });
			const by = { kind: "plugin", plugin: tasksPlugin.name } as const;
			const made = await asServer(
				(server) =>
					makeWorkspace(
						things,
						SessionWorkspace,
						{
							workspace,
							name,
							input:
								chosen === null
									? {}
									: {
											model: {
												...(model ?? { thinking: "off" }),
												...Object.fromEntries(Object.entries(chosen).filter(([, value]) => value !== "")),
											} as ModelChoice,
										},
							by,
						},
						server,
					),
				ctx,
			);
			return made.workspace;
		};

		const begin = async (task: Task, workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
			const session = await makeSession(workspace, task.title, ctx, task.model);
			// Known before anything of it runs: what it says finds its piece, and a crash here begins no second one.
			await store.put({ session: sessionOf(session), list, workspace, task: task.id }, ctx);
			await update(
				(tasks) =>
					changed(tasks, task.id, {
						state: "working",
						session,
						note: "",
						options: [],
						wait: "",
						trouble: "",
						request: "",
						at: Date.now(),
					}),
				ctx,
			);
			await watching({ begun: [...now().watch.begun, Date.now()].slice(-100) }, ctx);
			signs.delete(task.id);
			const { made: copy } = await worktrees.begin({ session: sessionOf(session) }, ctx);
			await tell(session, begun(task, { copy, settings: now().settings }), `begin:${session}`, ctx, {
				entry: { kind: GivenEntry.kind, data: { title: task.title, brief: whole(task) } },
			});
		};
		const beginOr = async (task: Task, workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
			try {
				await begin(task, workspace, ctx);
			} catch (error) {
				reportError(`tasks: beginning ${task.id}`, error);
				const why = error instanceof Error ? error.message : String(error);
				await failing(task.id, `It couldn't be begun: ${why}`, ctx);
			}
		};
		/** Far too many began since anyone said a word: what waits is the person's to start now, and they hear of it. */
		const reined = async (ctx: Ctx<PiRoamPrincipal>): Promise<boolean> => {
			if (!isRunaway(now().watch, MOST)) return false;
			const { conversation } = now();
			const wrote = (await seeing(conversation, ctx, true))?.person ?? 0;
			if (wrote > now().watch.heard) await watching({ heard: wrote }, ctx);
			const { watch, tasks } = now();
			if (!isRunaway(watch, MOST)) return false;
			const waits = tasks.filter(({ state }) => state === "waiting").map(({ id }) => id);
			if (waits.length === 0) return true;
			await update((all) => waits.reduce((next, id) => moved(next, id, "proposed", "", Date.now()), [...all]), ctx);
			if (conversation !== null) {
				await tell(conversation, runaway(watch.begun.length), `runaway:${Date.now()}`, ctx, {
					entry: { kind: WokeEntry.kind, data: { why: "", at: Date.now(), late: 0 } },
				});
			}
			return true;
		};
		/** Begins what may; `most`: no more than so many in one go. */
		const go = async (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>, most = Number.POSITIVE_INFINITY) => {
			const waits = now().tasks.some(({ state }) => state === "waiting");
			const machine = waits ? await ground(workspace, ctx) : undefined;
			const pace: Pace = machine?.pace ?? "calm";
			const busy = waits && pace !== "calm" ? (machine?.name ?? "") : "";
			if (busy !== now().watch.busy) await watching({ busy }, ctx);
			for (let nth = 0; nth < most; nth++) {
				const [task] = startable(now().tasks, pace);
				if (task === undefined || (await reined(ctx))) return;
				await beginOr(task, workspace, ctx);
			}
		};
		/** Notes a failure, which the conversation hears of. */
		const failing = async (id: number, why: string, ctx: Ctx<PiRoamPrincipal>) => {
			await update((tasks) => changed(moved(tasks, id, "needs", why, Date.now()), id, { trouble: "failed" }), ctx);
			await report(id, ctx);
		};
		/** Its session asks for something through a request of Pi's own: the person is told once, and sees it here. */
		const asking = async (id: number, { requests, cost, working }: Seeing, ctx: Ctx<PiRoamPrincipal>) => {
			const [first] = requests;
			if (first === undefined) return;
			const again = requested.has(first.request);
			// It was told, and works on something else meanwhile.
			if (again && working) return;
			requested.add(first.request);
			await update(
				(tasks) =>
					changed(moved(tasks, id, "needs", "", Date.now()), id, {
						trouble: "asks",
						request: first.request,
						cost,
					}),
				ctx,
			);
			if (!again) await report(id, ctx);
		};
		/** A piece that was finished works once more: how it stood is kept for when that is over. */
		const working = async (id: number, ctx: Ctx<PiRoamPrincipal>) => {
			const { state } = taskOf(now().tasks, id);
			if (state === "done" || state === "review")
				await stored.update(
					(value: Stored) => ({
						...value,
						again: [...value.again.filter(({ task }) => task !== id), { task: id, was: state }],
						nudged: value.nudged.filter((one) => one !== taskOf(value.tasks, id).session),
					}),
					ctx,
				);
			await update((tasks) => moved(tasks, id, "working", "", Date.now()), ctx);
		};
		/** A piece came to its end: the next words to it begin a round of their own. */
		const over = (id: number, ctx: Ctx<PiRoamPrincipal>) =>
			stored.update(
				(value: Stored) => ({
					...value,
					again: value.again.filter(({ task }) => task !== id),
					nudged: value.nudged.filter((one) => one !== value.tasks.find((task) => task.id === id)?.session),
				}),
				ctx,
			);
		const landing = async (id: number, session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<Finished> => {
			const landed = await worktrees.land({ session: sessionOf(session) }, ctx);
			if (landed.kind === "conflict") return { kind: "conflict", files: [...landed.files] };
			if (landed.kind === "nothing") return { kind: "kept" };
			const { commits } = landed;
			const at = commits > 0 ? await spot(session, ctx) : undefined;
			const commit = at === undefined ? "" : await headOf(at, ctx);
			if (commit !== "")
				await update(
					(tasks) => changed(tasks, id, { landed: [...taskOf(tasks, id).landed, { commit, commits }] }),
					ctx,
				);
			return { kind: "landed", commits };
		};
		/** Looks at every piece at work, and notes its last sign of life. */
		const lookAll = async (ctx: Ctx<PiRoamPrincipal>, closely = false): Promise<Map<number, Seeing>> => {
			const all = new Map<number, Seeing>();
			await Promise.all(
				now().tasks.map(async ({ id, state, session, request, trouble }) => {
					if (session === null || (state !== "working" && request === "" && trouble !== "talks")) return;
					const how = await seeing(session, ctx);
					if (how === undefined) return;
					all.set(id, how);
					let sign: Sign = { at: how.at, what: how.doing };
					// The files are asked where its conversation has been quiet, or someone wants to know.
					if (closely || Date.now() - how.at > 5 * 60_000) {
						const at = await spot(session, ctx);
						const files = at === undefined ? [] : await uncommitted(at, ctx).catch(() => []);
						const last = at === undefined ? 0 : await touched(at, files, ctx).catch(() => 0);
						sign = {
							at: Math.max(how.at, last),
							what: how.doing,
							files: `${files.length === 0 ? "nothing" : files.length === 1 ? "1 file" : `${files.length} files`} uncommitted`,
						};
					}
					signs.set(id, sign);
				}),
			);
			return all;
		};
		/** How everything open stands, a line each, for a wake-up. */
		const standsNow = async (workspace: WorkspaceId, at: number, ctx: Ctx<PiRoamPrincipal>): Promise<string[]> => {
			const { tasks, later } = now();
			const { usual, slower } = usualOf(tasks);
			const open = tasks.filter(({ state }) => state !== "done" && state !== "stopped");
			return [
				...open.map(
					(task) =>
						`- ${task.id}. ${task.title}: ${pieceSays(task, { all: tasks, sign: signs.get(task.id), usual, now: at })}`,
				),
				...later.map(
					({ after, text }) => `- Once ${after.join(" and ")} ${after.length === 1 ? "is" : "are"} done: ${text}`,
				),
				...tasks.flatMap(({ id, title, session, state }) =>
					state === "done" && left.has(session ?? "")
						? [`- ${id}. ${title}: done, not archived: ${left.get(session ?? "")}`]
						: [],
				),
				...(await machineLines(workspace, ctx)).map((one) => `- ${one}`),
				...(slower ? ["- The last pieces took much longer than those before."] : []),
			];
		};
		/** Every machine that pieces work on or would, a line each. */
		const machineLines = async (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<string[]> => {
			const at = new Map<string, { here: number; from: WorkspaceId }>();
			const next = await asServer((server) => machineOf(workspace, server), ctx).catch(() => null);
			if (next !== null) at.set(next, { here: 0, from: workspace });
			for (const { state, session } of now().tasks) {
				if (state !== "working" || session === null) continue;
				const spot = await asServer((server) => spotOf(session, server), ctx).catch(() => null);
				if (spot === null) continue;
				at.set(spot.machine, {
					from: session,
					...at.get(spot.machine),
					here: (at.get(spot.machine)?.here ?? 0) + 1,
				});
			}
			return Promise.all(
				[...at].map(async ([machine, { here, from }]) => {
					const { name, reading, pace } = await asServer(
						(server) => machines.look({ workspace: from, machine: machine as MachineId }, server),
						ctx,
					);
					return machineLine(name, reading ?? undefined, pace, { here });
				}),
			);
		};
		const wakeUp = async (
			workspace: WorkspaceId,
			why: string,
			late: number,
			at: number,
			ctx: Ctx<PiRoamPrincipal>,
		) => {
			const { conversation } = now();
			if (conversation === null || !(await isLive(conversation, ctx))) return;
			await lookAll(ctx, true);
			await watching({ looks: [...now().watch.looks, { at: Date.now(), why }].slice(-20) }, ctx);
			const text = woken({ why, late: late > LATE ? long(late) : "", stands: await standsNow(workspace, at, ctx) });
			await tell(conversation, text, `wake:${at}`, ctx, {
				entry: { kind: WokeEntry.kind, data: { why, at: Date.now(), late: late > LATE ? late : 0 } },
			});
		};
		/** Clears away the pictures and videos that are too old to be looked at again. */
		const clear = async (workspace: WorkspaceId, at: number, ctx: Ctx<PiRoamPrincipal>) => {
			const old = now().shelf.filter((one) => isPast(one.at, at));
			if (old.length === 0 || at - swept < 60 * 60_000) return;
			swept = at;
			const gone = new Set<string>();
			for (const machine of new Set(old.map((one) => one.machine)))
				await asServer(async (server) => {
					const host = await reached({ things, keep: keep.value }, workspace, machine as MachineId, server);
					// One that can't be reached now is cleared another time.
					if (host === undefined) return;
					for (const { path } of old.filter((one) => one.machine === machine))
						if ((await host.env.remove(path, { force: true }, server)).ok) gone.add(path);
				}, ctx).catch((error: unknown) => reportError(`tasks: clearing old pictures on ${machine}`, error));
			await stored.update(
				(value: Stored) => ({
					...value,
					shelf: value.shelf.filter(({ path }) => !gone.has(path)),
					tasks: value.tasks.map((task) =>
						task.pictures.some((one) => gone.has(one.now.path))
							? { ...task, pictures: task.pictures.filter((one) => !gone.has(one.now.path)) }
							: task,
					),
				}),
				ctx,
			);
		};
		/** The pieces `task` names, or every one in one of `states`. */
		const chosen = (task: number | null, states: readonly Task["state"][]): Task[] =>
			task === null
				? now().tasks.filter(({ state }) => states.includes(state))
				: [taskOf(now().tasks, task)].filter(({ state }) => states.includes(state));

		/** The project's own folder, where nothing is changed from here. */
		const project = (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
			asServer(async (server) => {
				const { location } = await nearestDefaults(workspace, server);
				if (location?.kind !== "folder") return undefined;
				const { machine, folder } = location.location;
				const host = await reached({ things, keep: keep.value }, workspace, machine, server);
				return host === undefined ? undefined : { env: host.env, folder };
			}, ctx).catch(() => undefined);

		/** What a look at a piece's session says about where the piece stands. */
		const lookedAt = async (
			workspace: WorkspaceId,
			id: number,
			how: Seeing,
			at: number,
			ctx: Ctx<PiRoamPrincipal>,
		) => {
			const task = now().tasks.find((one) => one.id === id);
			if (task === undefined || task.session === null) return;
			if (task.request !== "") {
				// Settled, whoever did: it goes on, or ends its turn, which is heard of.
				if (!how.requests.some(({ request }) => request === task.request)) await working(id, ctx);
				return;
			}
			if (task.trouble === "talks") {
				const { session } = task;
				if (how.working || at - task.at < AWAY) return;
				if (await asServer((server) => isOpen(session, server), ctx).catch(() => true)) return;
				// They left it at that: it says how its piece stands.
				await working(id, ctx);
				const run = `${QUIET_NOW}${task.at}`;
				return ended({ workspace, id, session: sessionOf(session), run, failed: null, stopped: false }, ctx);
			}
			if (task.state !== "working") return;
			if (how.requests.length > 0) await asking(id, how, ctx);
			else if (!how.working && how.waiting === 0 && at - Math.max(task.at, how.at) > LOST)
				await ended(
					{
						workspace,
						id,
						session: sessionOf(task.session),
						run: `lost:${task.at}`,
						failed: null,
						stopped: false,
					},
					ctx,
				);
		};
		const ended = async (
			{
				workspace,
				id,
				session,
				run,
				failed,
				stopped,
			}: {
				readonly workspace: WorkspaceId;
				readonly id: number;
				readonly session: SessionId;
				readonly run: string;
				readonly failed: string | null;
				readonly stopped: boolean;
			},
			ctx: Ctx<PiRoamPrincipal>,
		) => {
			if (mine(id, session)?.state !== "working") return;
			const how = await seeing(session, ctx);
			// Words that came meanwhile are the next thing it does.
			if (how !== undefined && (how.working || how.waiting > 0)) return;
			if (how !== undefined) await update((tasks) => changed(tasks, id, { cost: how.cost }), ctx);
			if (stopped) {
				await update((tasks) => moved(tasks, id, "stopped", "", Date.now()), ctx);
				return goOn(runtime.value, list, workspace);
			}
			if (how !== undefined && how.requests.length > 0) return asking(id, how, ctx);
			if (failed === null) {
				// It said more about a question that is still open, and waits on.
				if (waitsOn(id) !== undefined) {
					await asksOn(id, ctx);
					const said = (how?.answer ?? "").trim().slice(0, 1_500);
					if (how?.talks === true || said === "") return;
					saidMeanwhile.set(id, said);
					return report(id, ctx);
				}
				// Finished before, and nothing of what was said since is left to land: its answer is the news.
				const was = now().again.find(({ task }) => task === id)?.was;
				const { dirty, ahead } =
					was === undefined
						? { dirty: 1, ahead: 1 }
						: await worktrees.standing({ session }, ctx).catch(() => ({ dirty: 1, ahead: 1 }));
				if (was !== undefined && dirty === 0 && (ahead === 0 || was === "review")) {
					const note = (how?.answer ?? "").trim().slice(0, 1_500);
					if (how?.talks === true) talked.add(id);
					else talked.delete(id);
					await update((tasks) => moved(tasks, id, was, note, Date.now()), ctx);
					await over(id, ctx);
					await report(id, ctx);
					return goOn(runtime.value, list, workspace);
				}
				// It answered a person who talks with it there: that is no end, and they are left in peace.
				if (how?.talks === true && !run.startsWith(QUIET_NOW)) {
					const note = how.answer.trim().slice(0, 1_500);
					return void (await update(
						(tasks) => changed(moved(tasks, id, "needs", note, Date.now()), id, { trouble: "talks" }),
						ctx,
					));
				}
				if (!now().nudged.includes(session)) {
					await stored.update(
						(value: Stored) => ({ ...value, nudged: [...value.nudged, session].slice(-300) }),
						ctx,
					);
					return void (await tell(session, NUDGE, `nudge:${run}`, ctx));
				}
			}
			await failing(id, failed ?? "It stopped without saying how it went.", ctx);
			goOn(runtime.value, list, workspace);
		};

		const onDecisions = (change: (all: readonly Decision[]) => Decision[], ctx: Ctx<PiRoamPrincipal>) =>
			stored.update((value: Stored) => ({ ...value, decisions: change(value.decisions) }), ctx);
		const onDecision = (id: number, change: Partial<Decision>, ctx: Ctx<PiRoamPrincipal>) =>
			onDecisions((all) => withChange(all, id, change), ctx);
		/** The first question piece `id` waits on. */
		const waitsOn = (id: number) => openOf(now().decisions).find(({ task }) => task === id);
		/** Piece `id` waits on the person, with the question it asked first. */
		const asksOn = async (id: number, ctx: Ctx<PiRoamPrincipal>) => {
			const first = waitsOn(id);
			if (first === undefined) return;
			const { question, options } = first;
			await update(
				(tasks) => changed(moved(tasks, id, "needs", question, Date.now()), id, { options: [...options] }),
				ctx,
			);
		};
		/** Takes requests out of the Inbox, behind the caller's answer: whoever asked may have to be woken for it. */
		const withdraw = (those: readonly Decision[]) => {
			for (const { session, request } of those) {
				if (request === "") continue;
				void runtime.value.host
					.root(
						async (ctx) => void (await (await askerOf(session, ctx)).withdraw({ request }, ctx)),
						BACKGROUND_CONTEXT,
					)
					.catch((error: unknown) => reportError("tasks: taking a question out of the Inbox", error));
			}
		};
		/** Closes the questions whose piece came to an end, and what a finished one was told is built on. */
		const sweep = async (ctx: Ctx<PiRoamPrincipal>) => {
			const { decisions, tasks } = now();
			const [closed, built] = [gone(decisions, tasks), keptOf(decisions, tasks)];
			if (closed.length + built.length === 0) return;
			const [over, on] = [new Set(closed.map(({ id }) => id)), new Set(built.map(({ id }) => id))];
			await onDecisions(
				(all) =>
					all.map((one) =>
						over.has(one.id) ? { ...one, state: "closed" } : on.has(one.id) ? { ...one, built: true } : one,
					),
				ctx,
			);
			withdraw(closed);
		};
		/** The files as `session` has them now; `""` where nothing can tell. */
		const printed = async (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
			const at = await spot(session, ctx);
			return at === undefined ? "" : printOf(at, ctx).catch(() => "");
		};
		/** Notes which answers something was built on: the files of the session that got them changed. */
		const lookBack = async (ctx: Ctx<PiRoamPrincipal>, only?: number) => {
			const those = now().decisions.filter(
				(one) => canChange(one) && one.task !== LEAD && (only === undefined || one.id === only),
			);
			for (const { id, session, print } of those) {
				const files = await printed(session, ctx);
				if (print === "" || files !== print) await onDecision(id, { built: true }, ctx);
			}
		};
		/** Has the answer reach who asked, and keeps it. A second one takes the first one's place. */
		const answered = async (
			workspace: WorkspaceId,
			{ id, task, session, question, answers, request, state, answer: before }: Decision,
			answer: string,
			by: Said,
			ctx: Ctx<PiRoamPrincipal>,
		) => {
			if (by !== null) await heard(ctx);
			const text = decided({ question, answer, before: state === "open" ? null : before });
			if (task !== LEAD) await awake(workspace, session, ctx);
			const [print] = await Promise.all([
				task === LEAD ? "" : printed(session, ctx),
				asServer(
					(server) =>
						delivered(
							session,
							"now",
							// The same answer after a crash is the same message.
							(whenBusy) =>
								tell(session, text, `decision:${id}:${answers + 1}`, ctx, {
									by,
									whenBusy,
									// Its card is there and says it.
									...(request === ""
										? {}
										: { entry: { kind: DecidedEntry.kind, data: { decision: id, question, answer } } }),
								}),
							server,
						),
					ctx,
				),
			]);
			await onDecision(
				id,
				{
					state: answer === "" ? "left" : "answered",
					answer,
					answers: answers + 1,
					print,
					built: task !== LEAD && print === "",
					told: true,
					else: false,
				},
				ctx,
			);
			if (task !== LEAD) await working(task, ctx);
			goOn(runtime.value, list, workspace);
		};

		return {
			go: ({ workspace }, ctx) =>
				inTurn(async () => {
					const { conversation } = now();
					if (conversation !== null && (await isLive(conversation, ctx)))
						await named(workspace, conversation, ctx);
					await sweep(ctx);
					await go(workspace, ctx);
					const { unheard, later, tasks } = now();
					if (now().conversation !== null && (unheard.length > 0 || later.some((one) => isOver(one, tasks))))
						hearOf(runtime.value, list);
					return null;
				}),
			hear: async (_args, ctx) => {
				if (gathering) return null;
				gathering = true;
				try {
					const from = Date.now();
					const waited = () => Date.now() - from;
					const asked = () => now().tasks.some(({ id, state }) => state === "needs" && now().unheard.includes(id));
					while (waited() < (asked() ? GATHER_ASKED : GATHER))
						await new Promise((resolve) => setTimeout(resolve, 250));
					const { conversation } = now();
					while (waited() < GATHER_MOST && (await seeing(conversation, ctx))?.working === true)
						await new Promise((resolve) => setTimeout(resolve, 1_000));
				} finally {
					gathering = false;
				}
				return inTurn(async () => {
					await hear(ctx);
					return null;
				});
			},
			talk: ({ workspace, model }, ctx) =>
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
					const session = await makeSession(workspace, name, ctx, model);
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
					if (proposed) return { ids, proposed, waits: "" };
					const machine = await ground(workspace, ctx);
					goOn(runtime.value, list, workspace);
					return {
						ids,
						proposed,
						waits:
							machine?.pace === "full"
								? `${machineLine(machine.name, machine.reading ?? undefined, "full", { here: now().tasks.filter(({ state }) => state === "working").length })}. They begin once it eases; \`change({ task, begin: true })\` begins one now.`
								: "",
					};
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
					await heard(ctx);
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
					await sweep(ctx);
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
			tell: ({ workspace, task: id, text, by, when }, ctx) =>
				inTurn(async () => {
					if (by !== null) await heard(ctx);
					const { session, state } = taskOf(now().tasks, id);
					if (session === null) {
						// Its session gets the words as it begins. A yes it waits for is still the person's to give.
						const waits = state === "waiting" || state === "proposed";
						await update((tasks) => {
							const kept = text === GO_ON ? [...tasks] : told(tasks, id, { text, by: by?.name ?? "" });
							return waits ? kept : moved(kept, id, "waiting", "", Date.now());
						}, ctx);
						goOn(runtime.value, list, workspace);
						return { how: "kept", says: "It hasn't begun: its session gets these words as it does." };
					}
					await awake(workspace, session, ctx);
					const answer = await asServer(
						(server) =>
							delivered(
								session,
								when,
								(whenBusy) => tell(session, text, `tell:${crypto.randomUUID()}`, ctx, { by, whenBusy }),
								server,
							),
						ctx,
					);
					await working(id, ctx);
					goOn(runtime.value, list, workspace);
					return answer;
				}),
			change: ({ workspace, task: id, title, brief, after, wait, first, begin, model, thinking }, ctx) =>
				inTurn(async () => {
					const { session, state } = taskOf(now().tasks, id);
					const open = session === null && (state === "waiting" || state === "proposed" || state === "stopped");
					if (!open && [brief, after, wait, first, begin].some((one) => one !== undefined))
						throw new RuleError(`Piece ${id} has begun: say what changes with \`tell\`, or stop it.`);
					if (title !== undefined) {
						if (session !== null && (await isLive(session, ctx)))
							await asServer((server) => rename({ session }, title.trim(), server), ctx);
						await update((tasks) => changed(tasks, id, { title: title.trim() }), ctx);
					}
					if (model !== undefined || thinking !== undefined) {
						if (session !== null)
							await asServer(
								(server) =>
									setModel(
										session,
										{
											...(model === undefined ? {} : { model }),
											...(thinking === undefined ? {} : { thinking }),
										},
										server,
									),
								ctx,
							);
						else await update((tasks) => changed(tasks, id, { model: chosenModel(model, thinking) }), ctx);
					}
					if (!open) return "Changed. A model counts from its next step on.";
					await update((tasks) => {
						const next = changed(tasks, id, {
							...(brief === undefined ? {} : { brief: brief.trim() }),
							...(after === undefined ? {} : { after: [...new Set(after)] }),
							// Held from now on: that is how long it has been.
							...(wait === undefined ? {} : { wait: wait.trim(), at: Date.now() }),
						});
						return first === true ? ahead(next, id) : next;
					}, ctx);
					if (begin === true) {
						if (await reined(ctx))
							throw new RuleError("Too many began since the person last wrote: ask them first.");
						await update((tasks) => changed(moved(tasks, id, "waiting", "", Date.now()), id, { after: [] }), ctx);
						await beginOr(taskOf(now().tasks, id), workspace, ctx);
						return "It has begun.";
					}
					goOn(runtime.value, list, workspace);
					return "Changed.";
				}),
			unheard: async () => now().unheard.length,
			see: ({ workspace }, ctx) => inTurn(() => see(workspace, ctx)),
			tidy: ({ workspace, now: at }, ctx) =>
				inTurn(async () => {
					await see(workspace, ctx);
					await clear(workspace, at, ctx);
					await forget(ctx);
					const waiting = finished(now());
					if (waiting.length === 0 && now().away.length === 0) return [];
					const archived = await things.archivedOf({ workspaces: waiting.map(({ session }) => session) }, ctx);
					const live = new Set<string>(archived.filter((one) => !one.archived).map((one) => one.workspace));
					const alone = new Set<string>();
					left.clear();
					for (const { session } of waiting) {
						if (!live.has(session)) continue;
						if (await isAlone(session, ctx)) alone.add(session);
						else if (await hasWork(session, ctx))
							left.set(session, "there is work in it that isn't on the main branch");
					}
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
								trouble: "",
								request: "",
								wait: "",
								pictures: [],
								landed: [],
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
					const landed = await landing(id, session, ctx);
					if (landed.kind === "conflict") {
						await tell(session, conflicted(landed.files), `conflict:${crypto.randomUUID()}`, ctx);
						await update((tasks) => moved(tasks, id, "working", "", Date.now()), ctx);
						return landed;
					}
					await update((tasks) => moved(tasks, id, "done", note, Date.now()), ctx);
					goOn(runtime.value, list, workspace);
					return landed;
				}),
			undo: ({ workspace, task: of }, ctx) =>
				inTurn(async () => {
					const { landed, title } = taskOf(now().tasks, of);
					if (landed.length === 0)
						throw new RuleError(`Nothing of piece ${of} is known to be on the main branch.`);
					const undo = `Undo: ${title}`.slice(0, 200);
					let id = 0;
					await update((tasks) => {
						const next = added(
							tasks,
							[{ title: undo, brief: undoing(taskOf(tasks, of)) }],
							Date.now(),
							"stopped",
						);
						id = next.ids[0] as number;
						return next.tasks;
					}, ctx);
					// A session of its own, as for any piece: its copy is where it is done, whoever has to do it.
					const session = await makeSession(workspace, undo, ctx);
					await store.put({ session: sessionOf(session), list, workspace, task: id }, ctx);
					await update((tasks) => changed(tasks, id, { state: "working", session, at: Date.now() }), ctx);
					const { made: copy } = await worktrees.begin({ session: sessionOf(session) }, ctx);
					const at = copy ? await spot(session, ctx) : undefined;
					if (at !== undefined && (await revert(at, landed, title, ctx))) {
						const back = await landing(id, session, ctx);
						if (back.kind === "landed") {
							const note = `“${title}” is taken back, by a commit of its own.`;
							await update((tasks) => moved(tasks, id, "done", note, Date.now()), ctx);
							await update((tasks) => changed(tasks, of, { landed: [] }), ctx);
							return { task: id, done: true };
						}
					}
					const task = taskOf(now().tasks, id);
					await tell(session, begun(task, { copy, settings: now().settings }), `begin:${session}`, ctx, {
						entry: { kind: GivenEntry.kind, data: { title: undo, brief: task.brief } },
					});
					return { task: id, done: false };
				}),
			finish: ({ workspace, task: id, session, note, pictures: given }, ctx) =>
				inTurn(async () => {
					if (mine(id, session) === undefined) return { kind: "kept" };
					const how = await seeing(session, ctx);
					if (how !== undefined && how.waiting > 0) return { kind: "more" };
					const { lands } = now().settings;
					const landed: Finished = lands ? await landing(id, session, ctx) : { kind: "kept" };
					if (landed.kind === "conflict") return landed;
					const at = given.length === 0 ? undefined : await spot(session, ctx);
					const place = shelfOf(session);
					const pictures =
						at === undefined
							? []
							: given
									.filter((one) => filesOf(one).every((path) => isShelved(path, place)))
									.map((one) => ({ ...one, machine: at.machine, place, at: Date.now() }));
					if (pictures.length > 0)
						await stored.update(
							(value: Stored) => ({ ...value, shelf: [...value.shelf, ...onShelf(pictures)] }),
							ctx,
						);
					await update(
						(tasks) =>
							changed(moved(tasks, id, lands ? "done" : "review", note, Date.now()), id, {
								pictures,
								...(how === undefined ? {} : { cost: how.cost }),
							}),
						ctx,
					);
					await over(id, ctx);
					await report(id, ctx);
					// The answer goes first: its session's turn ends while the next ones begin.
					goOn(runtime.value, list, workspace);
					return landed;
				}),
			shelf: async ({ session }) => shelfOf(session),
			show: async ({ tasks: ids }) => {
				const shown = toShow(now().tasks, ids ?? undefined, Date.now());
				if (shown.length === 0)
					throw new RuleError(
						ids === null
							? "No piece has pictures to show."
							: `No pictures of piece ${ids.join(" or ")} are kept.`,
					);
				const seen = new Set(now().shelf.flatMap(({ path, seen }) => (seen ? [path] : [])));
				const unseen = shown.filter(({ picture }) => !seen.has(picture.now.path));
				if (unseen.length > 0)
					throw new RuleError(
						`Look at them yourself first: \`look({ task: ${unseen[0]?.task} })\`, and \`read\` each of its pictures.`,
					);
				return shown;
			},
			need: ({ task, session, question, options, because, unanswered }, ctx) =>
				inTurn(async () => {
					if (task !== LEAD && mine(task, session) === undefined)
						throw new RuleError("This session does that piece no longer.");
					const given = {
						task,
						session: session as string as WorkspaceId,
						question,
						options,
						because,
						unanswered,
					};
					const next = asked(now().decisions, given, Date.now());
					await onDecisions(() => next.decisions, ctx);
					withdraw(next.replaced);
					return next.id;
				}),
			asked: ({ workspace, decision, session, request }, ctx) =>
				inTurn(async () => {
					const { task, state, session: by } = decisionOf(now().decisions, decision);
					if ((by as string) !== session || state !== "open") return null;
					if (request === "") {
						await onDecision(decision, { state: "closed" }, ctx);
						return null;
					}
					// The conversation has its own as Pi puts it there.
					await onDecision(decision, { request, told: task === LEAD }, ctx);
					await requests.put({ request, list, workspace, decision }, ctx);
					if (task !== LEAD) {
						await asksOn(task, ctx);
						await report(task, ctx);
					}
					goOn(runtime.value, list, workspace);
					return null;
				}),
			decide: ({ workspace, decision, text, by }, ctx) =>
				inTurn(async () => {
					const words = text.trim();
					const { state, answer } = decisionOf(now().decisions, decision);
					// Said twice, or heard from its request already.
					if (state === "answered" && answer === words) return null;
					if (state !== "open") await lookBack(ctx, decision);
					const one = decisionOf(now().decisions, decision);
					if (one.state === "closed")
						throw new RuleError("That is no longer open: its work went on or was put away.");
					if (one.state !== "open" && !canChange(one))
						throw new RuleError("The first answer was built on already. Say in the chat what should change.");
					await answered(workspace, one, words, by, ctx);
					// Said in words: its request still waits in the Inbox.
					if (one.state === "open") withdraw([one]);
					return null;
				}),
			settled: ({ workspace, decision, how, text, by }, ctx) =>
				inTurn(async () => {
					const one = now().decisions.find(({ id }) => id === decision);
					// Answered on its card: that is how it came to be settled.
					if (one === undefined || !isAsked(one)) return null;
					if (how === "closed") await onDecision(decision, { state: "closed" }, ctx);
					else await answered(workspace, one, how === "left" ? "" : text.trim(), by, ctx);
					return null;
				}),
			other: async ({ decision }, ctx) => {
				await onDecisions((all) => all.map((one) => ({ ...one, else: one.id === decision })), ctx);
				return null;
			},
			acted: async ({ session }, ctx) => {
				const isIt = (one: Decision) => canChange(one) && one.task === LEAD && (one.session as string) === session;
				if (now().decisions.some(isIt))
					await onDecisions((all) => all.map((one) => (isIt(one) ? { ...one, built: true } : one)), ctx);
				return null;
			},
			find: async ({ decision, session }, ctx) => {
				const { request, task, at } = decisionOf(now().decisions, decision);
				return asServer(
					async (server) => (await askerOf(session, server)).find({ request, task, at }, server),
					ctx,
				);
			},
			resumed: ({ task: id, session }, ctx) =>
				inTurn(async () => {
					const state = mine(id, session)?.state;
					if (state !== undefined && state !== "working") await working(id, ctx);
					return null;
				}),
			ended: ({ workspace, task: id, session, run, failed, stopped }, ctx) =>
				inTurn(async () => {
					await ended({ workspace, id, session, run, failed, stopped }, ctx);
					return null;
				}),
			wake: ({ at, after, why }, ctx) =>
				inTurn(async () => {
					if (after.length === 0) await watching({ next: at ?? 0, why: at === null ? "" : why, mark: "" }, ctx);
					else {
						for (const id of after) taskOf(now().tasks, id);
						const one = { after: [...new Set(after)].sort((a, b) => a - b), text: why.trim() };
						await stored.update(
							(value: Stored) => ({
								...value,
								later: [
									...value.later.filter((other) => other.after.join() !== one.after.join()),
									...(one.text === "" ? [] : [one]),
								].slice(-50),
							}),
							ctx,
						);
						if (now().later.some((later) => isOver(later, now().tasks))) hearOf(runtime.value, list);
					}
					return { next: now().watch.next, later: now().later };
				}),
			tick: async ({ workspace, now: at }, ctx) => {
				const { conversation, watch, tasks } = now();
				if (conversation === null) return null;
				const here = await asServer((server) => isOpen(conversation, server), ctx).catch(() => false);
				const open = tasks.some(({ state }) => state === "working" || state === "waiting" || state === "needs");
				if (!here && !open && watch.next === 0) return null;
				// Asked before its turn: a session that takes long to answer holds nothing else up.
				const all = await lookAll(ctx);
				return inTurn(async () => {
					const { here: last } = now().watch;
					if (here && at - last > AWAY) await watching({ here: at, before: last }, ctx);
					else if (here && at - last > 60_000) await watching({ here: at }, ctx);
					for (const [id, how] of all) await lookedAt(workspace, id, how, at, ctx);
					await sweep(ctx);
					await lookBack(ctx);
					await go(workspace, ctx, 1);
					const { next, why, mark, woken: before } = now().watch;
					if (next !== 0 && next <= at) {
						await wakeUp(workspace, why, at - next, next, ctx);
						await watching({ next: 0, why: "" }, ctx);
					} else if (next === 0) {
						const found = worthALook(now().tasks, signs, at);
						const due = netDue(found, { last: mark, woken: before, now: at });
						if (due !== undefined && (await seeing(conversation, ctx))?.working === false) {
							await watching({ mark: due, woken: [...before, at].slice(-10) }, ctx);
							await wakeUp(workspace, found.map((one) => one.why).join("; "), 0, at, ctx);
						}
					}
					return null;
				});
			},
			read: async ({ workspace }, ctx) => {
				const all = await lookAll(ctx);
				const { tasks, settings, watch, later, conversation } = now();
				const at = Date.now();
				const { usual, slower } = usualOf(tasks);
				const since = (at - watch.here > AWAY ? watch.here : watch.before) || at - 24 * 60 * 60_000;
				const costOf = ({ id, cost }: Task) => all.get(id)?.cost ?? cost;
				const done = tasks.filter(({ state }) => state === "done").sort((a, b) => b.at - a.at);
				const lately = done.filter((task, nth) => nth < DONE_READ || task.at >= since);
				const rows = [...tasks.filter(({ state }) => state !== "done"), ...lately];
				const news = rows.filter(
					(task) => task.at >= since && task.state !== "waiting" && task.state !== "proposed",
				);
				return {
					settings: { lands: settings.lands, asks: settings.asks, archives: settings.archives },
					tasks: rows.map((task) => ({
						id: task.id,
						title: task.title,
						state: task.state,
						session: task.session,
						says: pieceSays(task, { all: tasks, sign: signs.get(task.id), usual, now: at }),
						note: task.note.slice(0, 600),
						options: task.options,
						after: task.after,
						wait: task.wait,
						at: task.at,
						minutes: Math.round(workedOn(task, at) / 60_000),
						cost: cents(costOf(task)),
					})),
					more: done.length - lately.length,
					machines: await machineLines(workspace, ctx),
					usual: usual === 0 ? "" : `${long(usual)}${slower ? ", the last ones much longer" : ""}`,
					wake: watch.next === 0 ? null : { at: watch.next, why: watch.why },
					later,
					since: {
						at: since,
						lines: news.map(
							(task) =>
								`${task.id}. ${task.title}: ${pieceSays(task, { all: tasks, usual: 0, now: at })}${task.note === "" ? "" : `. ${task.note.slice(0, 300)}`} (${dollars(costOf(task))})`,
						),
					},
					cost: {
						pieces: cents(tasks.reduce((sum, task) => sum + costOf(task), 0)),
						here: cents((await seeing(conversation, ctx))?.cost ?? 0),
					},
				};
			},
			look: async ({ workspace, task: id, session: asked }, ctx) => {
				const { tasks } = now();
				const task =
					id === null ? tasks.find(({ session }) => session !== null && session === asked) : taskOf(tasks, id);
				const session = task?.session ?? asked;
				if (task === undefined && session !== null)
					await asServer((server) => sessionIn(workspace, session, server), ctx);
				const live = session !== null && (await isLive(session, ctx));
				const how = live ? await seeing(session, ctx) : undefined;
				const at = live ? await spot(session, ctx) : undefined;
				const there = at !== undefined && (await at.env.exists(at.folder, ctx).then((one) => one.ok && one.value));
				// Its copy is cleared away with it: what landed is in the project's own folder.
				const home = there ? at : await project(workspace, ctx);
				const { ahead } = there
					? await worktrees
							.standing({ session: sessionOf(session as WorkspaceId) }, ctx)
							.catch(() => ({ ahead: 0 }))
					: { ahead: 0 };
				const work =
					home === undefined
						? { commits: [], files: [] }
						: await made(home, task?.landed ?? [], ahead, ctx).catch(() => ({ commits: [], files: [] }));
				if (task !== undefined && how !== undefined) signs.set(task.id, { at: how.at, what: how.doing });
				const looked = new Set(task?.pictures.map((one) => one.now.path));
				if (now().shelf.some(({ path, seen }) => !seen && looked.has(path)))
					await stored.update(
						(value: Stored) => ({
							...value,
							shelf: value.shelf.map((one) => (looked.has(one.path) ? { ...one, seen: true } : one)),
						}),
						ctx,
					);
				return {
					session,
					says:
						task !== undefined
							? pieceSays(task, {
									all: tasks,
									sign: signs.get(task.id),
									usual: usualOf(tasks).usual,
									now: Date.now(),
								})
							: how === undefined
								? "in the Archive, or it can't say"
								: how.working
									? `at work: ${how.doing}`
									: "at nothing now",
					brief: task === undefined ? "" : whole(task),
					answer: how?.answer ?? task?.note ?? "",
					at: how?.at ?? task?.at ?? 0,
					...work,
					uncommitted: there ? await uncommitted(at, ctx).catch(() => []) : [],
					checks: live
						? await asServer((server) => checksOf(session, runtime.value, server).catch(() => ""), ctx)
						: "",
					cost: cents(how?.cost ?? task?.cost ?? 0),
					pictures: task?.pictures ?? [],
				};
			},
		};
	});
}

const cents = (amount: number) => Math.round(amount * 100) / 100;

/** Whether all that `later` waits for is done, or taken away. */
const isOver = ({ after }: Later, tasks: readonly Task[]): boolean =>
	after.every((id) => (tasks.find((task) => task.id === id)?.state ?? "done") === "done");
const same = (one: Later, other: Later) => one.text === other.text && one.after.join() === other.after.join();
