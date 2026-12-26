// How a project stands, in one look: what of it waits on the person, else what is at work. Values in, values out.
import { openOf } from "./decisions.ts";
import type { Decision, Task, TaskState } from "./shapes.ts";

export type Stands = {
	readonly when: "needs" | "now" | "last";
	/** Its questions, its pieces that wait on the person, its pieces at work, or nothing. */
	readonly what: "question" | "piece" | "work" | "";
	readonly count: number;
	/** The question, or the piece's name: the one there is, else the newest. */
	readonly words: string;
	/** Since when (epoch ms); `0`: nothing was begun there. */
	readonly at: number;
};

/** The states a person has to do something about. */
const WAIT: readonly TaskState[] = ["needs", "proposed", "review"];

export function standsAt(tasks: readonly Task[], decisions: readonly Decision[]): Stands {
	const newest = <One extends { readonly at: number }>(all: readonly One[]) =>
		all.reduce<One | undefined>((one, other) => (one === undefined || other.at > one.at ? other : one), undefined);
	const questions = openOf(decisions);
	const question = newest(questions);
	if (question !== undefined)
		return { when: "needs", what: "question", count: questions.length, words: question.question, at: question.at };
	const of = (states: readonly TaskState[]) => tasks.filter(({ state }) => states.includes(state));
	const [waits, works] = [of(WAIT), of(["working"])];
	const piece = newest(waits);
	if (piece !== undefined)
		return { when: "needs", what: "piece", count: waits.length, words: piece.title, at: piece.at };
	const work = newest(works);
	if (work !== undefined) return { when: "now", what: "work", count: works.length, words: work.title, at: work.at };
	return { when: "last", what: "", count: 0, words: "", at: newest(tasks)?.at ?? 0 };
}
