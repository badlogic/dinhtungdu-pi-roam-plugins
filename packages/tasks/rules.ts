// What a list of tasks allows: what may be begun, what may wait for what. Values in, values out.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Pace } from "./load.ts";
import { untried } from "./points.ts";
import { CALM, type NewTask, type Settings, type Task, type TaskState, UNASKED, type Word } from "./shapes.ts";
import type { Away, Known, Stored } from "./stored.ts";

/** A change the list doesn't allow, in words a person or an agent reads. */
export class RuleError extends Error {}

export const TASKS_MAX = 300;

/** What a piece has before anything came of it. */
export const FRESH = {
	wait: "",
	trouble: "",
	request: "",
	cost: 0,
	model: null,
	pictures: [],
	landed: [],
	points: [],
	proof: "",
} satisfies Partial<Task>;

/**
 * The tasks to begin now, first in the list first: nothing they wait for is left. What waits for a calm moment has it
 * only on a machine at ease, and on one that has too much already nothing begins.
 */
export function startable(tasks: readonly Task[], pace: Pace): Task[] {
	if (pace === "full") return [];
	const done = new Set(tasks.filter(({ state }) => state === "done").map(({ id }) => id));
	return tasks.filter(
		({ state, after, wait }) =>
			state === "waiting" &&
			(wait === "" || (wait === CALM && pace === "calm")) &&
			after.every((id) => done.has(id)),
	);
}

/** How many pieces may begin without a word from a person: a start that never ends stops here. */
export const RUNAWAY = 40;

/** Whether nobody has said anything since far too many pieces began. */
export const isRunaway = ({ begun, heard }: Pick<Stored["watch"], "begun" | "heard">, most = RUNAWAY): boolean =>
	begun.filter((at) => at > heard).length >= most;

/** Whether the person is asked before `count` pieces start; `ask`: the agent finds they should be, set or not. */
export const isBig = (count: number, ask: boolean, { asks }: Pick<Settings, "asks">): boolean =>
	ask || (asks && count > UNASKED);

/** What a person may stop: what works or has a question, and what would begin by itself. */
export const STOPPABLE: readonly TaskState[] = ["working", "needs", "waiting"];

export function added(
	tasks: readonly Task[],
	given: readonly NewTask[],
	at: number,
	state: TaskState = "waiting",
): { tasks: Task[]; ids: number[] } {
	if (tasks.length + given.length > TASKS_MAX)
		throw new RuleError(`A project holds at most ${TASKS_MAX} pieces of work.`);
	const first = Math.max(0, ...tasks.map(({ id }) => id)) + 1;
	const next = given.map(
		({ title, brief, after, wait, model, thinking, points }, index): Task => ({
			...FRESH,
			id: first + index,
			title: title.trim(),
			brief: brief.trim(),
			after: [...new Set(after ?? [])],
			state,
			session: null,
			note: "",
			options: [],
			at,
			worked: 0,
			said: [],
			wait: (wait ?? "").trim(),
			model: chosenModel(model, thinking),
			points: untried(points ?? []),
		}),
	);
	const all = [...tasks, ...next];
	checked(all);
	return { tasks: all, ids: next.map(({ id }) => id) };
}

/** The model a piece is to run on, as far as it was chosen: what is left open is the project's. */
export const chosenModel = (model: NewTask["model"], thinking: NewTask["thinking"]): Task["model"] =>
	model === undefined && thinking === undefined
		? null
		: { provider: "", model: "", ...model, thinking: thinking ?? "" };

/** With piece `id` ahead of all others that wait. */
export function ahead(tasks: readonly Task[], id: number): Task[] {
	const task = taskOf(tasks, id);
	return [task, ...tasks.filter((one) => one !== task)];
}

export function taskOf(tasks: readonly Task[], id: number): Task {
	const task = tasks.find((one) => one.id === id);
	if (task === undefined) throw new RuleError(`There is no piece ${id} here.`);
	return task;
}

export function changed(tasks: readonly Task[], id: number, change: Partial<Omit<Task, "id">>): Task[] {
	taskOf(tasks, id);
	const all = tasks.map((task) =>
		task.id === id ? { ...task, worked: workedOn(task, change.at ?? task.at), ...change } : task,
	);
	if (change.after !== undefined) checked(all);
	return all;
}

/** How long `task` was worked on by `now` (ms). */
export const workedOn = ({ state, at, worked }: Pick<Task, "state" | "at" | "worked">, now: number): number =>
	state === "working" ? worked + Math.max(0, now - at) : worked;

export const moved = (tasks: readonly Task[], id: number, state: TaskState, note: string, at: number): Task[] =>
	changed(tasks, id, { state, note, at, options: [], trouble: "", request: "", wait: "", proof: "" });

/** How much can be said to a piece before it begins. */
const WORDS_MAX = 50;

/** With `word` kept for piece `id`, whose session hasn't begun: it stands as it stood, whoever has yet to say yes. */
export function told(tasks: readonly Task[], id: number, word: Word): Task[] {
	const { said } = taskOf(tasks, id);
	if (said.length >= WORDS_MAX) throw new RuleError(`Piece ${id} has ${WORDS_MAX} messages waiting: begin it first.`);
	return changed(tasks, id, { said: [...said, word] });
}

/** Without task `id`; what waited for it no longer does. */
export function without(tasks: readonly Task[], id: number): Task[] {
	taskOf(tasks, id);
	return tasks
		.filter((task) => task.id !== id)
		.map((task) => ({ ...task, after: task.after.filter((one) => one !== id) }));
}

/** Refuses a task that waits for one that isn't there, or, over others, for itself. */
function checked(tasks: readonly Task[]): void {
	const by = new Map(tasks.map((task) => [task.id, task]));
	const fine = new Set<number>();
	const visit = (id: number, path: readonly number[]): void => {
		if (fine.has(id)) return;
		if (path.includes(id)) throw new RuleError(`These wait for each other: ${[...path, id].join(", ")}.`);
		const task = by.get(id);
		if (task === undefined) throw new RuleError(`${path.at(-1)} waits for ${id}, which isn't there.`);
		for (const one of task.after) visit(one, [...path, id]);
		fine.add(id);
	};
	for (const { id } of tasks) visit(id, []);
}

/** How long a finished piece's session is left where it is, so that a quick word to it still finds it (ms). */
export const QUIET = 10 * 60_000;

/** The finished pieces whose sessions may be on their way to the Archive: their end was told, and none was put there yet. */
export const finished = ({
	tasks,
	unheard,
	away,
	settings,
}: Pick<Stored, "tasks" | "unheard" | "away" | "settings">): (Task & { readonly session: WorkspaceId })[] =>
	settings.archives
		? tasks.flatMap((task) => {
				const { session, state, id, at } = task;
				if (session === null || state !== "done" || unheard.includes(id)) return [];
				return away.some((one) => one.session === session && one.at === at && one.put)
					? []
					: [{ ...task, session }];
			})
		: [];

/**
 * Who goes to the Archive at `now`, and how the others stand. `live`: the sessions not in it already; `alone`: those with
 * nobody at them and nothing left in them. One a person took out again stays out, until its piece is worked on anew.
 */
export function tidied(
	{ tasks, away }: Pick<Stored, "tasks" | "away">,
	waiting: readonly { readonly session: WorkspaceId; readonly at: number }[],
	{
		live,
		alone,
		now,
	}: { readonly live: ReadonlySet<string>; readonly alone: ReadonlySet<string>; readonly now: number },
): { readonly away: Away[]; readonly due: WorkspaceId[] } {
	const put = away.filter(
		(one) =>
			one.put &&
			tasks.some(({ session, at, state }) => session === one.session && at === one.at && state === "done"),
	);
	const due: WorkspaceId[] = [];
	const next = waiting.flatMap(({ session, at }): Away[] => {
		if (!live.has(session)) return [{ session, at, since: now, put: true }];
		if (!alone.has(session)) return [];
		const since = away.find((one) => one.session === session && one.at === at)?.since ?? now;
		if (now - since >= QUIET) due.push(session);
		return [{ session, at, since, put: now - since >= QUIET }];
	});
	return { away: [...put, ...next], due };
}

/** How many sessions a project remembers, the ones last seen. */
const KNOWN_MAX = 1_000;

/** The register of a project's sessions with `live` as they are now; the same array where nothing about any changed. */
export function noted(known: readonly Known[], live: readonly Known[]): Known[] {
	const by = new Map(known.map((one) => [one.session, one]));
	const news = live.filter((one) => {
		const before = by.get(one.session);
		return before === undefined || before.name !== one.name || before.parent !== one.parent;
	});
	if (news.length === 0) return known as Known[];
	const changed = new Set(news.map(({ session }) => session));
	return [...known.filter(({ session }) => !changed.has(session)), ...news].slice(-KNOWN_MAX);
}
