// Whether a run of an agent still shows a sign of life, and what to end when it hasn't for too long: the call that hangs,
// else the model's answer. By what Durable says of the run as it goes on. Values in, values out.
import type { LiveState } from "@earendil-works/pi-roam/v1/web";

export type { LiveState };

/** How long nothing may come (ms) of a model's answer, and of a tool that has no limit of its own. */
export type Patience = { readonly model: number; readonly tool: number };
export const PATIENCE: Patience = { model: 10 * 60_000, tool: 15 * 60_000 };
/** How much longer than its limit a command may take to end (ms): then the machine doesn't answer. */
export const OVERTIME = 60_000;

/** Waits for other agents, who are watched themselves. */
const WAITS_FOR_OTHERS = /^pi__subagents__/;

/** What changes whenever anything of the run does. */
export function signOf({ run, generation, tools = [], nestedTools = [], compactions = [] }: LiveState): string {
	const of = ({
		callId,
		status,
		output,
		droppedBytes,
		details,
	}: (typeof tools)[number] | (typeof nestedTools)[number]) => [
		callId,
		status,
		output?.length ?? 0,
		droppedBytes ?? 0,
		details === undefined ? 0 : JSON.stringify(details).length,
	];
	return JSON.stringify([
		run?.taskId,
		run?.turns,
		generation?.attempt,
		generation?.retry?.at,
		generation?.deferred?.pollAt,
		generation?.message === undefined ? 0 : JSON.stringify(generation.message).length,
		tools.map(of),
		nestedTools.map(of),
		compactions.map(({ taskId, attempt }) => [taskId, attempt]),
	]);
}

export type Hangs =
	| { readonly kind: "model" }
	| { readonly kind: "tool"; readonly task: number; readonly name: string };

/**
 * What hangs in a run that showed nothing new for `silent` ms; `undefined`: nothing, or it waits for something known.
 * `overdue`: whether a command's own limit is over since long.
 */
export function hanging(
	{ run, generation, tools = [], nestedTools = [] }: LiveState,
	silent: number,
	patience: Patience,
	overdue: (task: number) => boolean = () => false,
): Hangs | undefined {
	if (run === undefined || run.afterRun !== undefined || run.yield !== undefined) return undefined;
	const all = [...tools, ...nestedTools].filter(({ status }) => status !== "done");
	if (all.length > 0) {
		// A script is as alive as what it called.
		const callers = new Set(nestedTools.filter(({ status }) => status !== "done").map((one) => one.parentTaskId));
		const last = all.filter(
			({ taskId, status }) => status === "running" && taskId !== undefined && !callers.has(taskId),
		);
		const late = last.find(({ name, taskId }) => name === "bash" && overdue(taskId as number));
		if (late !== undefined) return { kind: "tool", task: late.taskId as number, name: late.name };
		// A command has its limit; a call that is parked waits for a person, a moment, or another's word.
		const waits = all.some(({ name, status }) => (status !== "running" && status !== "pending") || name === "bash");
		if (waits || last.length === 0 || silent < patience.tool) return undefined;
		const one = last.find(({ name }) => !WAITS_FOR_OTHERS.test(name));
		return one === undefined ? undefined : { kind: "tool", task: one.taskId as number, name: one.name };
	}
	if (generation?.retry !== undefined || generation?.deferred !== undefined) return undefined;
	return silent >= patience.model ? { kind: "model" } : undefined;
}
