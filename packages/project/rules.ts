// What a list of tasks allows: what may be begun, what may wait for what. Values in, values out.
import type { NewTask, Settings, Task, TaskState } from "./contract.ts";

/** A change the list doesn't allow, in words a person or an agent reads. */
export class RuleError extends Error {}

export const TASKS_MAX = 300;

/** The tasks to begin now, first in the list first: nothing they wait for is left, and there is room for them. */
export function startable(tasks: readonly Task[], { running, atOnce }: Settings): Task[] {
	if (!running) return [];
	const done = new Set(tasks.filter(({ state }) => state === "done").map(({ id }) => id));
	const room = atOnce - tasks.filter(({ state }) => state === "working").length;
	return tasks
		.filter(({ state, after }) => state === "waiting" && after.every((id) => done.has(id)))
		.slice(0, Math.max(0, room));
}

/** Nothing is being worked on, and nothing can be until someone does something. */
export const isAtRest = (tasks: readonly Task[], settings: Settings): boolean =>
	!tasks.some(({ state }) => state === "working") && startable(tasks, settings).length === 0;

export function added(tasks: readonly Task[], given: readonly NewTask[], at: number): { tasks: Task[]; ids: number[] } {
	if (tasks.length + given.length > TASKS_MAX) throw new RuleError(`A list holds at most ${TASKS_MAX} tasks.`);
	const first = Math.max(0, ...tasks.map(({ id }) => id)) + 1;
	const next = given.map(
		({ title, brief, after }, index): Task => ({
			id: first + index,
			title: title.trim(),
			brief: brief.trim(),
			after: [...new Set(after ?? [])],
			state: "waiting",
			session: null,
			note: "",
			at,
		}),
	);
	const all = [...tasks, ...next];
	checked(all);
	return { tasks: all, ids: next.map(({ id }) => id) };
}

export function taskOf(tasks: readonly Task[], id: number): Task {
	const task = tasks.find((one) => one.id === id);
	if (task === undefined) throw new RuleError(`There is no task ${id} in this list.`);
	return task;
}

export function changed(tasks: readonly Task[], id: number, change: Partial<Omit<Task, "id">>): Task[] {
	taskOf(tasks, id);
	const all = tasks.map((task) => (task.id === id ? { ...task, ...change } : task));
	if (change.after !== undefined) checked(all);
	return all;
}

export const moved = (tasks: readonly Task[], id: number, state: TaskState, note: string, at: number): Task[] =>
	changed(tasks, id, { state, note, at });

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
		if (path.includes(id)) throw new RuleError(`These tasks wait for each other: ${[...path, id].join(", ")}.`);
		const task = by.get(id);
		if (task === undefined) throw new RuleError(`Task ${path.at(-1)} waits for task ${id}, which isn't there.`);
		for (const one of task.after) visit(one, [...path, id]);
		fine.add(id);
	};
	for (const { id } of tasks) visit(id, []);
}
