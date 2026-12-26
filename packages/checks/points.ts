// What is decided about points without a disk or a session: what a try shows, how a point stands for the files there are,
// and what may be said and put down. "Proven" is worked out here, from the steps; nobody can say it.
import type { Point, PointBrief, PointStanding, Seen, Standing, Step, Tally, Try } from "./contract.ts";
import { endOf } from "./rules.ts";

/** How long a try is kept (ms), its pictures with it: without them it shows nothing. */
export const KEPT_FOR = 28 * 24 * 60 * 60_000;
/** How many tries of one point are kept: files that come back count again. */
export const TRIES_KEPT = 4;
/** How much is kept of what a program printed at a step: its end. */
export const READ_KEPT = 4_000;

/** The folder of a session's uploads its pictures are in. */
export const SHELF = "proof";

export type Said = { readonly id: number; readonly text: string };
export type Kept = Try & { readonly point: number };

const shows = ({ picture, read }: Pick<Seen, "picture" | "read">) => picture !== null || read !== "";

/** What a try comes to; `undefined`: nothing, as there is nothing to look at. */
export function verdictOf({
	why,
	steps,
}: {
	readonly why: string;
	readonly steps: readonly Step[];
}): "proven" | "failed" | "unchecked" | undefined {
	if (steps.some(({ held }) => !held)) return "failed";
	if (why !== "") return "unchecked";
	return steps.some(shows) ? "proven" : undefined;
}

/** `tries`: the point's own, the newest first. `tree`: the files as they are (`""`: not known). */
export function pointNow({ id, text }: Said, tries: readonly Kept[], tree: string): Point {
	const last = tries.find((one) => tree !== "" && one.tree === tree) ?? tries[0];
	if (last === undefined) return { id, text, standing: "untried", last: null };
	const verdict = verdictOf(last) ?? "untried";
	// What couldn't be tried is no truer or falser for other files.
	const standing = last.tree === tree || verdict === "unchecked" ? verdict : "stale";
	const { at, by, conversation, name, machine, steps, why } = last;
	return { id, text, standing, last: { tree: last.tree, at, by, conversation, name, machine, steps, why } };
}

export const pointsNow = (said: readonly Said[], tries: readonly Kept[], tree: string): Point[] =>
	said.map((one) =>
		pointNow(
			one,
			tries.filter(({ point }) => point === one.id).toSorted((a, b) => b.at - a.at),
			tree,
		),
	);

export function briefOf({ id, text, standing, last }: Point): PointBrief {
	const wrong = standing === "failed" ? last?.steps.find(({ held }) => !held) : undefined;
	const note = wrong !== undefined ? `${wrong.did}: ${wrong.saw}` : standing === "unchecked" ? (last?.why ?? "") : "";
	return { id, text, standing, note };
}

export function tallyOf(points: readonly Pick<Point, "standing">[]): Tally {
	const of = (standing: PointStanding) => points.filter((one) => one.standing === standing).length;
	return {
		all: points.length,
		proven: of("proven"),
		failed: of("failed"),
		unchecked: of("unchecked"),
		stale: of("stale"),
		untried: of("untried"),
	};
}

/** Points and commands as one: the worst of it, and `passed` only when every point is proven and every command passed. */
export function wholeOf(commands: Standing, { all, proven, failed, stale }: Tally): Standing {
	if (commands === "running") return "running";
	if (commands === "failed" || failed > 0) return "failed";
	if (commands === "stale" || stale > 0) return "stale";
	if (commands === "unknown" || proven < all) return "unknown";
	return all > 0 ? "passed" : commands;
}

const plain = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * The list once `texts` are said: a point with the same words is the same point. One that failed can't be left out or
 * worded anew until it is seen to be true: what went wrong isn't written away.
 */
export function resaid(
	{ points, next }: { readonly points: readonly Said[]; readonly next: number },
	texts: readonly string[],
	tries: readonly Kept[],
): { readonly points: readonly Said[]; readonly next: number } | { readonly refused: string } {
	const wanted = [...new Set(texts.map(plain))].filter((text) => text !== "");
	const lost = points.find(({ id, text }) => {
		if (wanted.includes(text)) return false;
		const last = tries.filter(({ point }) => point === id).toSorted((a, b) => b.at - a.at)[0];
		return last !== undefined && verdictOf(last) === "failed";
	});
	if (lost !== undefined)
		return { refused: `“${lost.text}” failed when it was tried. It stays, in the same words, until it is proven.` };
	let id = next;
	return {
		points: wanted.map((text) => points.find((one) => one.text === text) ?? { id: id++, text }),
		next: id,
	};
}

/** Why what an agent gives is no proof; `""`: it is one, or says what kept it. */
export function flawOf(
	{ why, steps }: { readonly why: string; readonly steps: readonly Step[] },
	/** The files it was on, and those of the commit from before (`undefined`: no such commit; `null`: none given). */
	{
		tree,
		before,
		mends = false,
	}: {
		readonly tree: string;
		readonly before: string | null | undefined;
		/** The point says that a fault is mended: it is proven once it was seen to fail before. */
		readonly mends?: boolean;
	},
): string {
	const pairs = steps.filter((step) => step.before !== null).length;
	const verdict = verdictOf({ why, steps });
	if (verdict === undefined)
		return "There is nothing to look at: give at least one step a picture, or the file with what was printed or read. If it can't be tried, say why with `unchecked`.";
	if (before === undefined) return "There is no such commit as the one before the fix.";
	if (before === null) {
		if (pairs > 0) return "Say which commit the steps before the fix were taken on.";
		return mends && verdict === "proven"
			? "This point says that a fault is mended, so first see it fail: the same steps on the commit from before, given as `before`. If it went well there too, or can't be tried there, say so with `unchecked`."
			: "";
	}
	// Where it failed before, nothing could follow.
	const fault = steps.findIndex((step) => step.before?.held === false);
	const paired = fault < 0 ? steps.length : fault + 1;
	if (pairs === 0 || steps.slice(0, paired).some((step) => step.before === null))
		return "Take the same steps before the fix as after it, each up to the one that went wrong there.";
	if (before === tree) return "The files before the fix are the same as now.";
	if (fault < 0) return "Before the fix every step went well too, so these steps don't show what was wrong.";
	return "";
}

const HIDDEN = "•••";
const SECRETS: readonly (readonly [RegExp, string])[] = [
	[/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, HIDDEN],
	[/\b((?:set-)?cookie|(?:proxy-)?authorization)(["']?\s*[:=]\s*)[^\n]+/gi, `$1$2${HIDDEN}`],
	[
		/\b([\w-]*(?:password|passwd|secret|token|api[_-]?key|access[_-]?key))(["']?\s*[:=]\s*["']?)[^\s"'&,;}]+/gi,
		`$1$2${HIDDEN}`,
	],
	[/(:\/\/[^\s/:@]+:)[^\s/@]+(?=@)/g, `$1${HIDDEN}`],
	[
		/\b(?:sk|pk|rk)[-_][\w-]{16,}|\bgh[pousr]_\w{20,}|\bgithub_pat_\w{20,}|\bxox[a-z]-[\w-]{10,}|\bAKIA[0-9A-Z]{16}\b/g,
		HIDDEN,
	],
	[/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g, HIDDEN],
];
/** `text` without what looks like a password, a key or a session's cookie. */
export const masked = (text: string): string =>
	SECRETS.reduce((now, [secret, instead]) => now.replace(secret, instead), text);

const seen = <S extends Seen>(one: S): S => ({
	...one,
	saw: masked(one.saw),
	read: endOf(masked(one.read), READ_KEPT),
});
/** Steps as they are kept. */
export const cleaned = (steps: readonly Step[]): Step[] =>
	steps.map((step) => ({
		...seen(step),
		did: masked(step.did),
		before: step.before === null ? null : seen(step.before),
	}));

/** The files of some tries, to be cleared away with them. */
export const filesOf = (steps: readonly Step[]): string[] =>
	steps
		.flatMap((step) => [step, ...(step.before === null ? [] : [step.before])])
		.flatMap(({ picture, film }) => [picture?.path ?? "", film])
		.filter((path) => path !== "");

/** Which of one point's tries are too many. */
export const tooMany = <T extends { readonly at: number }>(tries: readonly T[]): readonly T[] =>
	tries.toSorted((a, b) => b.at - a.at).slice(TRIES_KEPT);
