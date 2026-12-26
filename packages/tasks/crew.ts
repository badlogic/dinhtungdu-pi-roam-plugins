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
import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { makeWorkspace, type ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { Asked } from "./asked.ts";
import type { PointSeen } from "./checks.ts";
import { TasksId } from "./contract.ts";
import { openOf } from "./decisions.ts";
import { delivered } from "./deliver.ts";
import { AWAY, deskOf } from "./desk.ts";
import { GivenEntry, type News, NewsEntry, WokeEntry } from "./entries.ts";
import { finishedOf } from "./finished.ts";
import { machineLine, type Pace } from "./load.ts";
import { Machines, type Stands } from "./machine.ts";
import { messages } from "./messages.ts";
import { Naming } from "./naming.ts";
import { isAtWork, isOpen, rename } from "./places.ts";
import { tasksPlugin } from "./plugin.ts";
import { asBefore, found, outcomeOf, toLookAt, untried } from "./points.ts";
import { finishedIn, isReleased, provesIn, sayPoints, settledIn, stopProof } from "./proving.ts";
import { questionsOf } from "./questions.ts";
import { readingOf } from "./reading.ts";
import { LATE, long, netDue, worthALook } from "./report.ts";
import { headOf, revert } from "./repository.ts";
import {
	added,
	ahead,
	changed,
	chosenModel,
	isBig,
	isRunaway,
	moved,
	RUNAWAY,
	RuleError,
	STOPPABLE,
	startable,
	taskOf,
	told,
} from "./rules.ts";
import {
	agreed,
	begun,
	conflicted,
	isUntrue,
	NUDGE,
	news,
	notLanded,
	runaway,
	taken,
	undoing,
	whole,
	woken,
} from "./said.ts";
import { Change, Kept, Later, NewTask, Shown, type Task } from "./shapes.ts";
import { shelfOf } from "./shelf.ts";
import type { Seeing } from "./sight.ts";
import { CONVERSATION, WorkStore } from "./store.ts";
import { Known, type Stored } from "./stored.ts";
import { machineOf, setModel } from "./where.ts";
import { Finished, PiecesNow, Seen, Told, When } from "./work.ts";

/** Where the project's work lives: the project itself. */
const At = { workspace: WorkspaceId };
const One = { ...At, task: int() };
const OneOrAll = { ...At, task: nullable(int()) };
/** A step a piece's own session reports. */
const Own = { ...One, session: SessionId };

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

/** A piece's agent that is at nothing for this long, with nothing said of it, ended while nobody heard (ms). */
const LOST = 90_000;

/** How often it is looked again whether what was mended is tried anew, and how far apart (ms). */
const AGAINS = 20;
const APART = 1_500;

export const Crew = tasksPlugin.local("crew", {
	version: 7,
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
		/** Follows the proof of a piece that says it is done, to its end, and does what comes of it. */
		follow: method(obj(Own)),
		/** Whether what is finished here is proven by itself. */
		proves: method(obj({}), bool()),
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

/** Has a piece's proof followed behind the caller's answer: with no page open nothing else holds the project's work. */
function followIt(
	{ host }: Pick<ServerRuntime, "host">,
	list: TasksId,
	of: { readonly workspace: WorkspaceId; readonly task: number; readonly session: SessionId },
): void {
	void host
		.root(async (ctx) => void (await (await ctx.get(Crew, { list })).follow(of, ctx)), BACKGROUND_CONTEXT)
		.catch((error: unknown) => {
			// Found again by the next look (`tick`).
			if (!isReleased(error)) reportError("tasks: following a proof", error);
		});
}

export function serveCrew(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Crew, ({ list }, self) => {
		const desk = deskOf(self, list);
		const {
			now,
			stored,
			update,
			watching,
			inTurn,
			asServer,
			runtime,
			things,
			worktrees,
			mine,
			tell,
			isLive,
			awake,
			seeing,
			spot,
		} = desk;
		const store = self.get(WorkStore, {});
		const machines = self.get(Machines, {});
		const shelf = shelfOf(desk);
		const finished = finishedOf(desk);
		const reading = readingOf(desk, { machines, leftIn: finished.leftIn, looked: shelf.seen });
		const { signs, lookAll } = reading;
		/** The pieces whose last round a person had in their session. */
		const talked = new Set<number>();
		/** What a piece with an open question said to the conversation meanwhile, or one that isn't what it should be, by its number. */
		const saidMeanwhile = new Map<number, string>();
		/** Pi's own requests the person was told of. */
		const requested = new Set<string>();
		/** The pieces whose proof is followed now. */
		const followed = new Set<number>();
		/** A person had a word or a press about the work. */
		const heard = (ctx: Ctx<PiRoamPrincipal>) => watching({ heard: Date.now(), begun: [] }, ctx);
		const sessionOfTask = (id: number): WorkspaceId => {
			const { session } = taskOf(now().tasks, id);
			if (session === null) throw invalid("args", "tasks", { message: messages.message("noSession") });
			return session;
		};

		/** How the machine stands that new pieces of the project begin on; `undefined` where nothing names one. */
		const ground = (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<Stands | undefined> =>
			asServer(async (server) => {
				const machine = await machineOf(workspace, server);
				return machine === null ? undefined : machines.look({ workspace, machine }, server);
			}, ctx).catch((error: unknown) => {
				reportError("tasks: how busy the machine is", error);
				return undefined;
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
				if (shown.size > 0) await questions.shown(shown, ctx);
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
			const points = task.points.map(({ text }) => text);
			await sayPoints(session, points, runtime.value);
			const proves = await provesIn(session, runtime.value);
			await tell(session, begun(task, { copy, settings: now().settings, proves }), `begin:${session}`, ctx, {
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
			const text = woken({
				why,
				late: late > LATE ? long(late) : "",
				stands: await reading.standsNow(workspace, at, ctx),
			});
			await tell(conversation, text, `wake:${at}`, ctx, {
				entry: { kind: WokeEntry.kind, data: { why, at: Date.now(), late: late > LATE ? late : 0 } },
			});
		};
		/** The pieces `task` names, or every one in one of `states`. */
		const chosen = (task: number | null, states: readonly Task["state"][]): Task[] =>
			task === null
				? now().tasks.filter(({ state }) => states.includes(state))
				: [taskOf(now().tasks, task)].filter(({ state }) => states.includes(state));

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
			// Its proof goes on by itself, and is found again after a restart.
			else if (task.proof === "trying") {
				if (!how.working) followIt(runtime.value, list, { workspace, task: id, session: sessionOf(task.session) });
			} else if (!how.working && how.waiting === 0 && at - Math.max(task.at, how.at) > LOST)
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
			const { proof, points } = taskOf(now().tasks, id);
			if (stopped) {
				await update((tasks) => moved(tasks, id, "stopped", "", Date.now()), ctx);
				if (proof === "trying") stopProof(session as string as WorkspaceId, runtime.value);
				return goOn(runtime.value, list, workspace);
			}
			if (how !== undefined && how.requests.length > 0) return asking(id, how, ctx);
			// It said that it is done before: now it is tried, or what it mended is. One that broke off while it mended is no such.
			if (proof === "trying" && (failed === null || !points.some(({ standing }) => standing === "failed")))
				return followIt(runtime.value, list, { workspace, task: id, session });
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
					await update(
						(tasks) => changed(moved(tasks, id, was, note, Date.now()), id, { proof: asBefore(points) }),
						ctx,
					);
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

		/**
		 * What comes of a piece's proof, as `seen`: it is done and goes on main, or it isn't what it should be. `undefined`:
		 * nobody could prove it, which holds nothing up and is said. `again`: what was mended isn't tried yet.
		 */
		const proven = async (
			{
				workspace,
				id,
				session,
			}: { readonly workspace: WorkspaceId; readonly id: number; readonly session: SessionId },
			seen: Awaited<ReturnType<typeof settledIn>>,
			patient: boolean,
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<"over" | "again"> => {
			const piece = mine(id, session);
			if (piece?.state !== "working" || piece.proof !== "trying") return "over";
			const how = await seeing(session, ctx);
			const points = found(seen ?? piece.points.map(asUntried), piece.points);
			const note = (points: Task["points"], more: Partial<Task> = {}) =>
				update(
					(tasks) => changed(tasks, id, { points, ...(how === undefined ? {} : { cost: how.cost }), ...more }),
					ctx,
				);
			// What failed was sent back to it: the end of its turn is the next that is heard.
			if (how !== undefined && (how.working || how.waiting > 0)) {
				await note(points);
				return "over";
			}
			if (patient && seen?.some(({ standing }) => standing === "stale") === true) return "again";
			const pictures = await shelf.copied(toLookAt(seen ?? []), session, ctx);
			const shown = points.map((one, at) => ({
				...one,
				picture: pictures.find(({ nth }) => nth === at)?.picture.now.path ?? "",
			}));
			const proof = {
				proof: "over",
				points: shown,
				...(pictures.length === 0 ? {} : { pictures: pictures.map(({ picture }) => picture) }),
			} as const;
			if (outcomeOf(proof) === "failed") {
				const answer = (how?.answer ?? "").trim().slice(0, 1_500);
				if (answer !== "") saidMeanwhile.set(id, answer);
				await failing(id, isUntrue(shown), ctx);
				await note(shown, proof);
				goOn(runtime.value, list, workspace);
				return "over";
			}
			const { lands } = now().settings;
			const back = async (text: string) => {
				await note(shown, { proof: "" });
				await tell(session as string as WorkspaceId, text, `landing:${crypto.randomUUID()}`, ctx);
				return "over" as const;
			};
			try {
				const landed: Finished = lands
					? await landing(id, session as string as WorkspaceId, ctx)
					: { kind: "kept" };
				if (landed.kind === "conflict") return back(conflicted(landed.files));
			} catch (error) {
				return back(notLanded(error instanceof Error ? error.message : String(error)));
			}
			await update((tasks) => moved(tasks, id, lands ? "done" : "review", taskOf(tasks, id).note, Date.now()), ctx);
			await note(shown, proof);
			await over(id, ctx);
			await report(id, ctx);
			goOn(runtime.value, list, workspace);
			return "over";
		};

		const questions = questionsOf(desk, {
			requests: self.get(Asked, {}),
			heard,
			working,
			report,
			goesOn: (workspace) => goOn(runtime.value, list, workspace),
		});
		const { sweep, lookBack, waitsOn, asksOn } = questions;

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
					const proves = await provesIn(session, runtime.value);
					await tell(session, taken(text, { copy, settings, proves }), `take:${id}:${session}`, ctx, {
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
						those.map(async ({ session, state, proof }) => {
							if (session === null || state !== "working") return;
							if (proof === "trying") stopProof(session, runtime.value);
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
			change: ({ workspace, task: id, title, brief, after, wait, first, begin, model, thinking, points }, ctx) =>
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
					if (points !== undefined) {
						const { points: old, proof } = taskOf(now().tasks, id);
						// What was found of others is no proof of these.
						await update(
							(tasks) =>
								changed(tasks, id, {
									points: untried(points),
									proof: proof === "trying" ? proof : "",
								}),
							ctx,
						);
						if (session !== null)
							await sayPoints(
								session,
								points,
								runtime.value,
								old.map(({ text }) => text),
							);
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
			see: ({ workspace }, ctx) => inTurn(() => finished.see(workspace, ctx)),
			tidy: ({ workspace, now: at }, ctx) =>
				inTurn(async () => {
					await finished.see(workspace, ctx);
					await shelf.clear(workspace, at, ctx);
					return finished.tidy(workspace, at, ctx);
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
								points: untried(taskOf(tasks, task).points.map(({ text }) => text)),
								proof: "",
							}),
						ctx,
					);
					goOn(runtime.value, list, workspace);
					return null;
				}),
			land: ({ workspace, task: id }, ctx) =>
				inTurn(async () => {
					const session = sessionOfTask(id);
					const { note, proof } = taskOf(now().tasks, id);
					const landed = await landing(id, session, ctx);
					if (landed.kind === "conflict") {
						await tell(session, conflicted(landed.files), `conflict:${crypto.randomUUID()}`, ctx);
						await update((tasks) => moved(tasks, id, "working", "", Date.now()), ctx);
						return landed;
					}
					await update((tasks) => changed(moved(tasks, id, "done", note, Date.now()), id, { proof }), ctx);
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
					const proves = await provesIn(session, runtime.value);
					await tell(session, begun(task, { copy, settings: now().settings, proves }), `begin:${session}`, ctx, {
						entry: { kind: GivenEntry.kind, data: { title: undo, brief: task.brief } },
					});
					return { task: id, done: false };
				}),
			finish: async ({ workspace, task: id, session, note, pictures: given }, ctx) => {
				const piece = mine(id, session);
				if (piece === undefined) return { kind: "kept" };
				const more = async () => ((await seeing(session, ctx))?.waiting ?? 0) > 0;
				if (await more()) return { kind: "more" };
				const at = session as string as WorkspaceId;
				// One that was finished before is tried for what it changed since, and what that could break.
				const again = now().again.some(({ task }) => task === id);
				if (!again)
					await sayPoints(
						at,
						piece.points.map(({ text }) => text),
						runtime.value,
					);
				// Not in the work's turn: a look at the change takes a while, and holds nobody else up.
				const proof = await finishedIn(at, runtime.value);
				return inTurn(async () => {
					if (mine(id, session) === undefined) return { kind: "kept" };
					const how = await seeing(session, ctx);
					if (how !== undefined && how.waiting > 0) return { kind: "more" };
					const { lands } = now().settings;
					if (proof === "tries") {
						// What isn't committed is said now, while its agent is there to do it.
						const { dirty } = lands ? await worktrees.standing({ session }, ctx) : { dirty: 0 };
						if (dirty > 0)
							throw new RuleError(
								`${dirty === 1 ? "1 file isn't" : `${dirty} files aren't`} committed. Commit first.`,
							);
						const at = given.length === 0 ? undefined : await spot(session, ctx);
						const pictures = at === undefined ? [] : await shelf.put(given, session, at.machine, ctx);
						if (mine(id, session)?.state !== "working") await working(id, ctx);
						await update((tasks) => changed(tasks, id, { note, pictures, proof: "trying" }), ctx);
						return { kind: "tries" };
					}
					const landed: Finished = lands ? await landing(id, session, ctx) : { kind: "kept" };
					if (landed.kind === "conflict") return landed;
					const at = given.length === 0 ? undefined : await spot(session, ctx);
					const pictures = at === undefined ? [] : await shelf.put(given, session, at.machine, ctx);
					await update(
						(tasks) =>
							changed(moved(tasks, id, lands ? "done" : "review", note, Date.now()), id, {
								pictures,
								...(again
									? { proof: proof === "broke" ? "over" : asBefore(taskOf(tasks, id).points) }
									: {
											proof: proof === "broke" ? "over" : "",
											points: untried(taskOf(tasks, id).points.map(({ text }) => text)),
										}),
								...(how === undefined ? {} : { cost: how.cost }),
							}),
						ctx,
					);
					await over(id, ctx);
					await report(id, ctx);
					// The answer goes first: its session's turn ends while the next ones begin.
					goOn(runtime.value, list, workspace);
					return landed;
				});
			},
			follow: async ({ workspace, task: id, session }, ctx) => {
				if (followed.has(id)) return null;
				followed.add(id);
				try {
					for (let nth = 0; ; nth++) {
						const seen = await settledIn(session as string as WorkspaceId, runtime.value);
						const next = await inTurn(() => proven({ workspace, id, session }, seen, nth < AGAINS, ctx));
						if (next === "over") return null;
						await new Promise((resolve) => setTimeout(resolve, APART));
					}
				} finally {
					followed.delete(id);
				}
			},
			proves: async () => {
				const { conversation } = now();
				return conversation !== null && provesIn(conversation, runtime.value);
			},
			shelf: async ({ session }) => shelf.placeOf(session),
			show: async ({ tasks }) => shelf.show(tasks),
			...questions.members,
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
			read: ({ workspace }, ctx) => reading.read(workspace, ctx),
			look: ({ workspace, task: id, session }, ctx) => reading.look(workspace, { id, session }, ctx),
		};
	});
}

/** A point nobody could try, as if it had been looked at. */
const asUntried = ({ text }: Task["points"][number], id: number): PointSeen => ({
	id,
	text,
	standing: "untried",
	note: "",
	machine: "",
	steps: [],
});

/** Whether all that `later` waits for is done, or taken away. */
const isOver = ({ after }: Later, tasks: readonly Task[]): boolean =>
	after.every((id) => (tasks.find((task) => task.id === id)?.state ?? "done") === "done");
const same = (one: Later, other: Later) => one.text === other.text && one.after.join() === other.after.join();
