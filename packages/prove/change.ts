// What was changed in a checkout since work began there, and whether a person could see, press, run or call any of it.
// By git and the names of the files, never by a model.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";

/** The files of a checkout at one moment. */
export type Files = {
	/** What git would call all of them, committed or not, without the ignored ones. */
	readonly tree: string;
	readonly head: string;
	/** Those that differ from the commit they stand on, and what git would call each. */
	readonly differ: ReadonlyMap<string, string>;
	/** When, in seconds. */
	readonly at: number;
};

/** In seconds: whoever waits for it is an agent about to work, or a person about to read its answer. */
const LIMIT = 20;

/**
 * On a copy of the index, with new objects in a folder that is thrown away: the repository is left untouched. The copy keeps
 * the original's times, by which git trusts it for all files but those written after it.
 */
const LOOK = `set -e
cd "$(git rev-parse --show-toplevel)"
index=$(git rev-parse --path-format=absolute --git-path index)
objects=$(git rev-parse --path-format=absolute --git-path objects)
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
if [ -f "$index" ]; then cp -p "$index" "$scratch/index"; fi
mkdir "$scratch/objects"
export GIT_INDEX_FILE="$scratch/index" GIT_OBJECT_DIRECTORY="$scratch/objects" GIT_ALTERNATE_OBJECT_DIRECTORIES="$objects"
git -c core.fsmonitor=false -c core.hooksPath=/dev/null -c core.safecrlf=false -c advice.addEmbeddedRepo=false add -A .
tree=$(git write-tree --missing-ok)
head=$(git rev-parse --verify --quiet HEAD || true)
printf '%s\\0%s\\0' "$tree" "$head"
git diff-tree -r -z --raw --no-renames --no-abbrev "\${head:-$(git hash-object -t tree /dev/null)}" "$tree"`;

/** The files in `env`'s folder's checkout as they are; `undefined` where there is none, or git can't say. */
export async function filesIn(env: ExecutionEnv, context: Context): Promise<Files | undefined> {
	const at = Math.floor(Date.now() / 1_000);
	const out = await said(env, ["/bin/sh", "-c", LOOK], context);
	if (out === undefined) return undefined;
	const [tree = "", head = "", ...raw] = out.split("\0");
	const differ = new Map<string, string>();
	// `:mode mode name name status`, then the path.
	for (let nth = 0; nth + 1 < raw.length; nth += 2) differ.set(raw[nth + 1] ?? "", raw[nth]?.split(" ")[3] ?? "");
	return { tree, head, differ, at };
}

/** The files changed from `before` to `now`: by what isn't committed, and by commits made since. */
export async function changedIn(env: ExecutionEnv, before: Files, now: Files, context: Context): Promise<string[]> {
	if (now.tree === before.tree) return [];
	const files = new Set<string>();
	for (const [path, as] of now.differ) if (before.differ.get(path) !== as) files.add(path);
	for (const path of before.differ.keys()) if (!now.differ.has(path) && now.head === before.head) files.add(path);
	if (now.head !== before.head) {
		// What a pull or a rebase brings from others was committed before.
		const own = [
			"git",
			"log",
			"--no-merges",
			`--since=@${before.at}`,
			"--format=",
			"--name-only",
			"--no-renames",
			"-z",
		];
		const out = await said(env, [...own, now.head, ...(before.head === "" ? [] : [`^${before.head}`])], context);
		for (const name of (out ?? "").split("\0")) if (name.trim() !== "") files.add(name.trim());
	}
	return [...files];
}

async function said(env: ExecutionEnv, argv: readonly string[], context: Context): Promise<string | undefined> {
	let out = "";
	const done = await env.exec(
		argv,
		{
			cwd: env.cwd,
			timeout: LIMIT,
			env: { GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
			onOutput: (text, _context, { stream }) => {
				if (stream === "stdout") out += text;
			},
		},
		context,
	);
	return done.ok && done.value.exitCode === 0 ? out : undefined;
}

/** Files nobody sees, presses, runs or calls by themselves: words, tests, and what sets up the tools around the code. */
const UNSEEN: readonly RegExp[] = [
	/\.(?:md|markdown|rst|adoc|txt|log|patch|diff)$/i,
	/(?:^|\/)(?:LICEN[CS]E|NOTICE|AUTHORS|CODEOWNERS|CHANGELOG)[^/]*$/i,
	/(?:^|\/)(?:__tests__|__snapshots__|__mocks__|tests?|specs?|e2e|cypress|fixtures|testdata)\//i,
	/(?:[._-](?:test|spec|stories)\.[a-z]+|\.snap)$/i,
	/(?:^|\/)(?:test_[^/]+\.py|[^/]+_test\.(?:go|py|rb|exs?|dart)|conftest\.py)$/i,
	/(?:^|\/)\.[^/]+(?:\/|$)/,
	/(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|bun\.lockb?|go\.sum|[^/]+\.lock)$/,
	/(?:^|\/)(?:tsconfig[^/]*|biome\.jsonc?|(?:eslint|prettier|jest|vitest|playwright)\.config\.[a-z]+)$/,
];
export const mayBeSeen = (files: readonly string[]): boolean =>
	files.some((path) => !UNSEEN.some((one) => one.test(path)));
