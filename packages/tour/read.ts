// A folder's whole change against its base, read through Pi's own review object (`Vcs`): by the page as the person
// looking, by the worker as the session's agents. Nothing here runs git.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { LocationInput } from "@earendil-works/pi-roam/v1/harness";
import type { ChangedFiles, FilePatch, FileStatus, StackRead, VcsRange } from "@earendil-works/pi-roam/v1/vcs";

/** What is read of `Vcs`: its own methods. */
export type Review = {
	stack(args: { at: LocationInput }, context: Context): Promise<StackRead>;
	files(args: { at: LocationInput; range: VcsRange; folder?: string }, context: Context): Promise<ChangedFiles>;
	patch(
		args: { at: LocationInput; range: VcsRange; path: string; previous?: string },
		context: Context,
	): Promise<FilePatch>;
};

/** One thing that changed: a file, or a new folder of a hundred files and more, whose path ends with `/`. */
export type Entry = {
	readonly path: string;
	readonly previous?: string | undefined;
	readonly status: FileStatus;
	readonly additions: number;
	readonly deletions: number;
	readonly binary: boolean;
	/** How many files it stands for: more than one for a folder. */
	readonly count: number;
};

export type Change = {
	readonly root: string;
	readonly branch: string;
	/** What it is compared with; `""` when there is nothing to compare with. */
	readonly base: string;
	/** The first lines of its commits, oldest first. */
	readonly commits: readonly string[];
	readonly range: VcsRange;
	/** When it was read: the working copy keeps its name while its files change. */
	readonly at: number;
	readonly entries: readonly Entry[];
	/** More files than Pi lists. */
	readonly cut: boolean;
};

/** Everything `at`'s folder has that its base doesn't, what isn't committed too; `undefined` when it has nothing. */
export async function changeAt(review: Review, at: LocationInput, context: Context): Promise<Change | undefined> {
	const read = await review.stack({ at }, context);
	if (read.kind === "none") return undefined;
	const { root, branch, base, revisions } = read.stack;
	const newest = revisions[0];
	const oldest = revisions.at(-1);
	if (newest === undefined || oldest === undefined) return undefined;
	const range = { from: oldest.revision, to: newest.revision };
	const { files, folders, cut } = await review.files({ at, range }, context);
	const entries: Entry[] = [
		...files.map((file) => ({ ...file, count: 1 })),
		...folders.map(({ path, files: count }) => ({
			path: `${path}/`,
			status: "added" as const,
			additions: 0,
			deletions: 0,
			binary: false,
			count,
		})),
	].sort((a, b) => (a.path < b.path ? -1 : 1));
	if (entries.length === 0) return undefined;
	const commits = revisions
		.filter(({ kind }) => kind === "commit")
		.map(({ title }) => title)
		.reverse();
	return { root, branch, base: base?.name ?? "", commits, range, at: Date.now(), entries, cut: cut || read.stack.cut };
}

/** How many patches are asked for at once. */
const AT_ONCE = 8;

/**
 * What each entry of `change` is now, for `keep`: a file's patch, a folder's list of files with their counts. Handed on
 * one by one, so a large change is never held whole.
 */
export async function eachContent(
	review: Review,
	at: LocationInput,
	{ range, entries }: Change,
	keep: (entry: Entry, content: string) => Promise<void> | void,
	context: Context,
): Promise<void> {
	let next = 0;
	const reader = async () => {
		for (let entry = entries[next++]; entry !== undefined; entry = entries[next++]) {
			const { path, previous, binary } = entry;
			if (path.endsWith("/"))
				await keep(entry, JSON.stringify(await review.files({ at, range, folder: path.slice(0, -1) }, context)));
			else {
				const { text } = await review.patch(
					{ at, range, path, ...(previous === undefined ? {} : { previous }) },
					context,
				);
				// A binary file's patch says only that it differs, and by which contents.
				await keep(entry, binary ? text : bodyOf(text));
			}
		}
	};
	await Promise.all(Array.from({ length: Math.min(AT_ONCE, entries.length) }, reader));
}

/** A patch without git's names of the two contents: they change when only the way there did. */
function bodyOf(patch: string): string {
	return patch.replace(/^index [0-9a-f]+\.\.[0-9a-f]+/m, "index");
}

/** A short mark of `content`: the same content, the same mark. */
export async function markOf({ status, additions, deletions }: Entry, content: string): Promise<string> {
	const bytes = new TextEncoder().encode(`${status} ${additions} ${deletions}\n${content}`);
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return [...new Uint8Array(digest).slice(0, 12)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The paths whose mark is another in `now` than in `then`, those in only one of them too. */
export function differing(then: Readonly<Record<string, string>>, now: ReadonlyMap<string, string>): string[] {
	const paths = new Set([...Object.keys(then), ...now.keys()]);
	return [...paths].filter((path) => then[path] !== now.get(path)).sort();
}
