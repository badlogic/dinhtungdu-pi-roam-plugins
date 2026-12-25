// What the person is asked and what became of it: values in, values out. A question is open until it is answered, left
// to Pi, or no longer matters; its answer can be changed until something was built on it.
import type { Decision, Task } from "./contract.ts";
import { RuleError } from "./rules.ts";

/** A question nobody has answered. */
export const UNANSWERED = {
	request: "",
	because: "",
	unanswered: "",
	state: "open",
	answer: "",
	answers: 0,
	print: "",
	built: false,
	told: false,
	else: false,
} satisfies Partial<Decision>;

/** How many that are over are kept, the newest. */
const KEPT = 100;

/** The number the project's conversation has as one who asks. */
export const LEAD = 0;

export const isOpen = ({ state }: Pick<Decision, "state">): boolean => state === "open";
/** Those open, the oldest first. */
export const openOf = (decisions: readonly Decision[]): Decision[] =>
	decisions.filter(isOpen).sort((a, b) => a.at - b.at);

export function decisionOf(decisions: readonly Decision[], id: number): Decision {
	const one = decisions.find((decision) => decision.id === id);
	if (one === undefined) throw new RuleError(`There is no decision ${id} here.`);
	return one;
}

export const withChange = (
	decisions: readonly Decision[],
	id: number,
	change: Partial<Omit<Decision, "id">>,
): Decision[] => decisions.map((one) => (one.id === id ? { ...one, ...change } : one));

type Given = Pick<Decision, "task" | "session" | "question" | "options" | "because" | "unanswered">;

const plain = (question: string) => question.toLowerCase().replaceAll(/\W+/gu, " ").trim();

/** With one more. The same question asked again by the same session takes the place of the one before: `replaced`. */
export function asked(
	decisions: readonly Decision[],
	{ question, options, because, unanswered, ...by }: Given,
	at: number,
): { readonly decisions: Decision[]; readonly id: number; readonly replaced: readonly Decision[] } {
	const id = Math.max(0, ...decisions.map((one) => one.id)) + 1;
	const replaced = decisions.filter(
		(one) => isOpen(one) && one.session === by.session && plain(one.question) === plain(question),
	);
	const next: Decision = {
		...UNANSWERED,
		...by,
		id,
		at,
		question: question.trim(),
		options: [...new Set(options.map((option) => option.trim()))],
		because: options.length === 0 ? "" : because.trim(),
		unanswered: unanswered.trim(),
	};
	const all = decisions.map((one) => (replaced.includes(one) ? { ...one, state: "closed" as const } : one));
	const over = all.filter((one) => !isOpen(one));
	const old = new Set(over.slice(0, Math.max(0, over.length - KEPT)));
	return { decisions: [...all.filter((one) => !old.has(one)), next], id, replaced };
}

/** Those open whose piece came to an end, was taken away, or is done by another session now. */
export const gone = (decisions: readonly Decision[], tasks: readonly Task[]): Decision[] =>
	decisions.filter((one) => {
		if (!isOpen(one) || one.task === LEAD) return false;
		const piece = tasks.find(({ id }) => id === one.task);
		return piece?.session !== one.session || ["done", "review", "stopped"].includes(piece.state);
	});

/** Those answered whose piece came to its end by it: nothing of them can be changed. */
export const kept = (decisions: readonly Decision[], tasks: readonly Task[]): Decision[] =>
	decisions.filter((one) => {
		if (one.built || (one.state !== "answered" && one.state !== "left") || one.task === LEAD) return false;
		const piece = tasks.find(({ id }) => id === one.task);
		return piece?.session !== one.session || piece.state === "done" || piece.state === "review";
	});

/** Whether the person can still answer it anew. */
export const canChange = ({ state, built }: Pick<Decision, "state" | "built">): boolean =>
	(state === "answered" || state === "left") && !built;
