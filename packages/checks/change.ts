// What the work in a session changed, decided without a disk: which commits and files are its own, and whether a person
// could see, press, run or call any of it. Values in, values out; `tree.ts` asks git.
import { arr, obj, type Static, str } from "@earendil-works/pi-roam/v1";

/** A file that differs from the commit it stands on, and what git calls it now (all zeros: it is gone). */
const Entry = obj({ path: str(), as: str() });
type Entry = Static<typeof Entry>;

/** Where a session's work begins: its checkout, the commit it stood on, and what was changed there before it began. */
export const Base = obj({ top: str(), head: str(), entries: arr(Entry) });
export type Base = Static<typeof Base>;
export const NO_BASE: Base = { top: "", head: "", entries: [] };

/** What came of it since. `before`: the commit without it (`""`: there is none). */
export const Change = obj({ files: arr(str()), before: str() });
export type Change = Static<typeof Change>;

/** The entries of `git diff-tree -z --raw`: `:mode mode name name status`, then the path. */
export function entriesOf(raw: string): Entry[] {
	const parts = raw.split("\0");
	const entries: Entry[] = [];
	for (let at = 0; at + 1 < parts.length; at += 2)
		entries.push({ path: parts[at + 1] ?? "", as: (parts[at] ?? "").split(" ")[3] ?? "" });
	return entries;
}

/** The files that differ now and didn't in the same way before the work began. */
export const filesOf = (now: readonly Entry[], before: readonly Entry[]): string[] => {
	const were = new Map(before.map(({ path, as }) => [path, as]));
	return now.filter(({ path, as }) => were.get(path) !== as).map(({ path }) => path);
};

/** How git's log of a checkout names a commit made there, and none that came from elsewhere. */
const MADE =
	/^(?:commit|cherry-pick|revert|am)\b|^(?:pull --rebase|rebase)\b.*\((?:pick|reword|edit|squash|fixup|continue)\)/;

/**
 * Of the commits in `listed` (a line each, the newest first) those made in this checkout, by its log of `moves`. Without
 * such a log all of them, where they are `since` a commit that is known.
 */
export function commitsOf(listed: string, moves: string, since: boolean): string[] {
	const all = listed.split("\n").filter((line) => line !== "");
	if (moves.trim() === "") return since ? all : [];
	const made = new Set(
		moves.split("\n").flatMap((line) => {
			const [commit = "", how = ""] = line.split("\t");
			return MADE.test(how) ? [commit] : [];
		}),
	);
	return all.filter((commit) => made.has(commit));
}

/** Files nobody sees, presses, runs or calls by themselves: words, tests, and what sets up the tools around the code. */
const UNSEEN: readonly RegExp[] = [
	/\.(?:md|markdown|rst|adoc|txt|log|patch|diff)$/i,
	/(?:^|\/)(?:LICEN[CS]E|NOTICE|AUTHORS|CODEOWNERS|CHANGELOG)[^/]*$/i,
	/(?:^|\/)(?:__tests__|__snapshots__|__mocks__|tests?|specs?|e2e|cypress|fixtures|testdata)\//i,
	/(?:[._-](?:test|spec|stories)\.[a-z]+|\.snap)$/i,
	/(?:^|\/)(?:test_[^/]+\.py|[^/]+_test\.(?:go|py|rb|exs?|dart)|conftest\.py)$/i,
	/(?:^|\/)\.(?:github|gitlab|circleci|vscode|idea|husky|changeset|cursor|claude|agents)\//,
	/(?:^|\/)\.(?:git[a-z]+|editorconfig|npmrc|nvmrc|prettier[^/]*|eslint[^/]*|gitlab-ci\.yml)$/,
	/(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Cargo\.lock|go\.sum|poetry\.lock|uv\.lock|Gemfile\.lock|composer\.lock)$/,
	/(?:^|\/)(?:tsconfig[^/]*|biome\.jsonc?|eslint\.config\.[a-z]+|prettier\.config\.[a-z]+|jest\.config\.[a-z]+|vitest\.config\.[a-z]+|playwright\.config\.[a-z]+)$/,
];

/** Whether any of `files` may be something a person sees, presses, runs or calls. For all others there is nothing to prove. */
export const mayBeSeen = (files: readonly string[]): boolean =>
	files.some((path) => !UNSEEN.some((one) => one.test(path)));
