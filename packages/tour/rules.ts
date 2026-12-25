// What makes a tour whole: the steps read from the model's answer, and every changed file put in exactly one of them.
// Pure, so tests read it without a session.
import type { Step } from "./contract.ts";

/** A step as the model answered it: its files are its word, not yet checked. */
export type Proposed = Pick<Step, "title" | "text" | "files">;

/** A changed file by its path, or a new folder of many by its path with `/` at its end. */
export type Named = { readonly path: string; readonly previous?: string | undefined };

/** More is no overview; the files of what is over go into the last step. */
const STEPS_MAX = 12;
const TITLE_MAX = 80;
const TEXT_MAX = 600;

/** The steps in the model's `answer`; `undefined` when it holds none. */
export function stepsIn(answer: string): Proposed[] | undefined {
	const from = answer.indexOf("{");
	const to = answer.lastIndexOf("}");
	if (from === -1 || to < from) return undefined;
	let read: unknown;
	try {
		read = JSON.parse(answer.slice(from, to + 1));
	} catch {
		return undefined;
	}
	const listed = (read as { readonly steps?: unknown }).steps;
	if (!Array.isArray(listed)) return undefined;
	const steps = listed.flatMap((each: unknown): Proposed[] => {
		if (typeof each !== "object" || each === null) return [];
		const { title, text, files } = each as Readonly<Record<string, unknown>>;
		const named = line(title, TITLE_MAX);
		if (named === "" || !Array.isArray(files)) return [];
		return [{ title: named, text: line(text, TEXT_MAX), files: files.filter((file) => typeof file === "string") }];
	});
	return steps.length === 0 ? undefined : steps.slice(0, STEPS_MAX);
}

/** `value` as one line of at most `max` characters; `""` when it is no text. */
function line(value: unknown, max: number): string {
	if (typeof value !== "string") return "";
	const words = value.replace(/[\s\p{Cc}]+/gu, " ").trim();
	return words.length <= max ? words : `${words.slice(0, max - 1).trimEnd()}…`;
}

/**
 * `proposed` with every one of `files` in exactly one step: in the first that names it, else in the first that names a
 * folder it is in (`src/cart/`), else in a last step for the rest. Names of nothing that changed are dropped, and steps
 * left with no file.
 */
export function covered(proposed: readonly Proposed[], files: readonly Named[]): Step[] {
	const known = new Map(files.map(({ path }) => [path, path]));
	for (const { path, previous } of files)
		if (previous !== undefined && !known.has(previous)) known.set(previous, path);
	const taken = new Set<string>();
	const steps = proposed.map(({ title, text, files: names }) => {
		const cleaned = names.map((name) => name.trim().replace(/^(?:\.\/|\/)+/, ""));
		const own: string[] = [];
		for (const name of cleaned) {
			const path = known.get(name) ?? known.get(`${name}/`);
			if (path === undefined || taken.has(path)) continue;
			taken.add(path);
			own.push(path);
		}
		return { title, text, own, folders: cleaned.filter((name) => name.endsWith("/")) };
	});
	// After every step has the files it names: a folder takes none that a later step names itself.
	for (const { own, folders } of steps)
		for (const folder of folders)
			for (const { path } of files)
				if (path.startsWith(folder) && !taken.has(path)) {
					taken.add(path);
					own.push(path);
				}
	const left = files.filter(({ path }) => !taken.has(path)).map(({ path }) => path);
	return [
		...steps.flatMap(({ title, text, own }) => (own.length === 0 ? [] : [{ title, text, files: own, rest: false }])),
		...(left.length === 0 ? [] : [{ title: "", text: "", files: left, rest: true }]),
	];
}

/** A kept tour's `steps` over the files as they are now: what is new since stands in the last step, what is gone is out. */
export function arranged(steps: readonly Step[], files: readonly Named[]): Step[] {
	return covered(
		steps.filter(({ rest }) => !rest),
		files,
	);
}

/** The most files a comment names. */
const NAMED_MAX = 40;

/** What the agent is told: which step, its files, and what the person says of it. */
export function commentOn(
	{ title, files }: Pick<Step, "title" | "files">,
	{ number, words }: { readonly number: number; readonly words: string },
): string {
	const named = files.slice(0, NAMED_MAX).map((path) => `- ${path}`);
	const more = files.length - named.length;
	return [
		words.trim(),
		"",
		`This is about step ${number} of the change's tour, “${title}”:`,
		...named,
		...(more > 0 ? [`- and ${more} more`] : []),
	].join("\n");
}
