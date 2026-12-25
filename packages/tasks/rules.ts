// What a list of tasks allows: what may be begun, what may wait for what. Values in, values out.
import { type NewTask, type Settings, type Task, type TaskState, UNASKED, type Word } from "./contract.ts";

/** A change the list doesn't allow, in words a person or an agent reads. */
export class RuleError extends Error {}

export const TASKS_MAX = 300;

/** The tasks to begin now, first in the list first: nothing they wait for is left, and there is room for them. */
export function startable(tasks: readonly Task[], { atOnce }: Pick<Settings, "atOnce">): Task[] {
	const done = new Set(tasks.filter(({ state }) => state === "done").map(({ id }) => id));
	const room = atOnce - tasks.filter(({ state }) => state === "working").length;
	return tasks
		.filter(({ state, after }) => state === "waiting" && after.every((id) => done.has(id)))
		.slice(0, Math.max(0, room));
}

/** Whether the person is asked before `count` pieces start; `ask`: the agent finds they should be. */
export const isBig = (count: number, ask: boolean, { asks }: Pick<Settings, "asks">): boolean =>
	asks && (ask || count > UNASKED);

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
		({ title, brief, after }, index): Task => ({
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
		}),
	);
	const all = [...tasks, ...next];
	checked(all);
	return { tasks: all, ids: next.map(({ id }) => id) };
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
	changed(tasks, id, { state, note, at, options: [] });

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
