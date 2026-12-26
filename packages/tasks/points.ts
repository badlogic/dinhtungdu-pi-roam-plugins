// What done means for a piece, as points a person could check, and how each was found by the agent that tried them: taken
// from what `tung.checks` answers, and said in words. Values in, values out.
import type { PointSeen, Seen } from "./checks.ts";
import type { Kept, Point, Task } from "./shapes.ts";

/** How many pictures of its proof a piece keeps. */
const PICTURES = 4;

/** Points nobody has tried yet. */
export const untried = (texts: readonly string[]): Point[] =>
	[...new Set(texts.map((text) => text.replace(/\s+/g, " ").trim()))]
		.filter((text) => text !== "")
		.map((text) => ({ text, standing: "untried", note: "", picture: "" }));

/**
 * How each stands once they were tried. What was tried on files that are no more shows nothing, but for one that failed: by
 * `before`, how they were found the last time, it is wrong until it is seen to be true.
 */
export const found = (seen: readonly PointSeen[], before: readonly Point[]): Point[] =>
	seen.map(({ text, standing, note, steps }) => {
		const was = before.find((one) => one.text === text);
		if (standing === "stale" || standing === "untried")
			return was?.standing === "failed"
				? { ...was, picture: "" }
				: { text, standing: "untried", note: "", picture: "" };
		return {
			text,
			standing,
			// What was seen, without what was done for it: the picture beside it shows that.
			note:
				(standing === "proven"
					? steps.findLast(({ held }) => held)?.saw
					: standing === "failed"
						? steps.find(({ held }) => !held)?.saw
						: undefined) ?? note,
			picture: "",
		};
	});

/**
 * What to look at of each point, its number first: how it stood at the end of the way there, beside how it was before where
 * a fault was mended, and the way as a film. A point that went wrong comes first, and each has one.
 */
export function toLookAt(
	seen: readonly PointSeen[],
): { readonly nth: number; readonly machine: string; readonly picture: Kept }[] {
	const shot = (one: Seen | null) => one?.picture ?? null;
	return seen
		.flatMap(({ standing, steps, machine }, nth) => {
			if (standing !== "proven" && standing !== "failed") return [];
			const last =
				(standing === "failed" ? steps.find((step) => !step.held && shot(step) !== null) : undefined) ??
				steps.findLast((step) => shot(step) !== null);
			const now = last === undefined ? null : shot(last);
			if (last === undefined || now === null) return [];
			// The film goes with the last step, whichever says most.
			const film = last.film !== "" ? last.film : (steps.findLast((step) => step.film !== "")?.film ?? "");
			return [
				{ nth, machine, wrong: standing === "failed", picture: { now, before: shot(last.before), video: film } },
			];
		})
		.sort((a, b) => Number(b.wrong) - Number(a.wrong) || a.nth - b.nth)
		.slice(0, PICTURES)
		.map(({ wrong: _, ...one }) => one);
}

/** A piece is what it was before: so is what was found of it. */
export const asBefore = (points: readonly Point[]): "over" | "" =>
	points.some(({ standing }) => standing !== "untried") ? "over" : "";

/** How the proof of a piece came out, in one word: the worst of its points. */
export type Outcome = "proven" | "failed" | "unchecked" | "unproven";
export function outcomeOf({ points, proof }: Pick<Task, "points" | "proof">): Outcome | undefined {
	if (proof !== "over") return undefined;
	const some = (standing: Point["standing"]) => points.some((one) => one.standing === standing);
	if (some("failed")) return "failed";
	if (points.length === 0 || some("untried")) return "unproven";
	return some("unchecked") ? "unchecked" : "proven";
}

const WORDS: Readonly<Record<Point["standing"], string>> = {
	untried: "not proven",
	proven: "proven",
	failed: "NOT TRUE",
	unchecked: "not checked",
};

/** The proof as the conversation reads it, a line for each point that isn't proven; `""` where nothing was to be proven. */
export function proofSays(piece: Pick<Task, "points" | "proof">): string {
	const outcome = outcomeOf(piece);
	const { points } = piece;
	if (outcome === undefined) return "";
	const proven = points.filter(({ standing }) => standing === "proven").length;
	if (outcome === "unproven" && proven === 0 && !points.some(({ standing }) => standing === "unchecked"))
		return "NOT PROVEN: trying it in the running app came to nothing.";
	return [
		`Another agent tried it in the running app: ${proven} of ${points.length} proven.`,
		...points
			.filter(({ standing }) => standing !== "proven")
			.map(({ text, standing, note }) => `  - ${WORDS[standing]}: ${text}${note === "" ? "" : ` (${note})`}`),
	].join("\n");
}
