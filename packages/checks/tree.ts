// Git and the shell on a session's machine: which folder of which repository a session works in, the fingerprint of the
// files as they are, what the project's files suggest, and running a command. Nothing here knows a session or a person.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { type Base, type Change, commitsOf, entriesOf, filesOf, NO_BASE } from "./change.ts";
import type { Result } from "./contract.ts";
import { endOf, LOCK_FILES, OUTPUT_KEPT, suggested } from "./rules.ts";
import { ProgramError, run } from "./where.ts";

/** A folder of a repository. */
export type Place = {
	/** The checkout's top folder. */
	readonly top: string;
	/** The repository itself, the same for all its worktrees. */
	readonly repository: string;
	/** The folder below the top (`""`: the top itself). */
	readonly below: string;
};

/** Seconds. */
const QUICK = 30;
const SLOW = 5 * 60;
export const COMMAND_MAX = 20 * 60;

const ENV = { GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" };

/** What `git log -g` is asked: each place HEAD was at in this checkout, the newest first, with what brought it there. */
const MOVES = ["git", "log", "-g", "-n", "500", "--format=%H%x09%gs", "HEAD"];

/**
 * Says the name git would give the files as they are, committed or not, without the ignored ones. It works on a copy of
 * the index and keeps new objects in a folder it throws away, so the repository is left untouched. The copy keeps the
 * index's own date: by it git tells which files it has to read again.
 */
const FINGERPRINT = `
set -e
index=$(git rev-parse --path-format=absolute --git-path index)
objects=$(git rev-parse --path-format=absolute --git-path objects)
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
if [ -f "$index" ]; then cp -p "$index" "$scratch/index"; fi
mkdir "$scratch/objects"
export GIT_INDEX_FILE="$scratch/index" GIT_OBJECT_DIRECTORY="$scratch/objects" GIT_ALTERNATE_OBJECT_DIRECTORIES="$objects"
git -c core.fsmonitor=false -c core.hooksPath=/dev/null -c core.safecrlf=false -c advice.addEmbeddedRepo=false add -A .
tree=$(git write-tree --missing-ok)`;
const NAMED = `${FINGERPRINT}
echo "$tree"`;
/** The files there are against the commit they stand on: its name (nothing before the first one), then each that differs. */
const DIFFERS = `${FINGERPRINT}
head=$(git rev-parse --verify --quiet HEAD || true)
echo "$head"
git diff-tree -r -z --raw --no-renames --no-abbrev "\${head:-$(git hash-object -t tree /dev/null)}" "$tree"`;
/** What the files named after `$1`, a commit or nothing, have become since it, as a patch; its start where it is long. */
const PATCH = `${FINGERPRINT}
from=\${1:-$(git hash-object -t tree /dev/null)}
shift
git -c core.quotePath=false diff --cached --no-ext-diff --no-textconv --no-color --no-renames "$from" -- "$@" | head -c 200000`;

const failed = ({ err }: { readonly err: string }) => {
	const words = err.split("\n").find((line) => /^(fatal|error): /.test(line)) ?? "Git failed.";
	return new ProgramError(words.replace(/^(fatal|error): /, ""));
};

/** Folders whose changes are never the project's. */
const UNWATCHED = [".git", "node_modules"];

/** One machine's checkouts. */
export class Checkouts {
	readonly #env: ExecutionEnv;

	constructor(env: ExecutionEnv) {
		this.#env = env;
	}

	/** Where `folder` is in a repository; `undefined` outside any. */
	async find(folder: string, context: Context): Promise<Place | undefined> {
		const asked = await this.#run(
			["git", "rev-parse", "--path-format=absolute", "--git-common-dir", "--show-toplevel", "--show-prefix"],
			folder,
			QUICK,
			context,
		);
		if (asked.code !== 0) return undefined;
		const [repository = "", top = "", prefix = ""] = asked.out.split("\n");
		return top === "" ? undefined : { top, repository, below: prefix.replace(/\/$/, "") };
	}

	/** The fingerprint of every file of the checkout at `top` that git doesn't ignore. */
	async fingerprint(top: string, context: Context): Promise<string> {
		const done = await this.#run(["/bin/sh", "-c", NAMED], top, SLOW, context);
		const tree = done.out.trim();
		if (done.code === 0 && /^[0-9a-f]{40,64}$/.test(tree)) return tree;
		throw failed(done);
	}

	/** Where the work in the checkout at `top` begins: the commit it stands on, and what differed from that already. */
	async base(top: string, context: Context): Promise<Base> {
		const { head, entries } = await this.#differs(top, context);
		return { top, head, entries };
	}

	/**
	 * What was changed at `top` since `base`, by commits made in this checkout and by what isn't committed. What a pull, a
	 * merge or a rebase brought in from others is none of it.
	 */
	async changed(top: string, base: Base | null, context: Context): Promise<Change> {
		const { head, entries } = await this.#differs(top, context);
		const from = base ?? { ...NO_BASE, top, head };
		const own: string[] = [];
		if (head !== "" && head !== from.head) {
			const known = from.head !== "" && (await this.committed(top, from.head, context)) !== "";
			const since = ["git", "rev-list", "--no-merges", "-n", "500", head, ...(known ? [`^${from.head}`] : [])];
			const [listed, moves] = [
				await this.#run(since, top, QUICK, context),
				await this.#run(MOVES, top, QUICK, context),
			];
			own.push(...commitsOf(listed.out, moves.code === 0 ? moves.out : "", known));
		}
		const files = new Set(filesOf(entries, from.top === top ? from.entries : []));
		for (let at = 0; at < own.length; at += 50) {
			const asked = ["git", "show", "--format=", "--name-only", "--no-renames", "-z", ...own.slice(at, at + 50)];
			const { out } = await this.#run(asked, top, QUICK, context);
			for (const name of out.split("\0")) if (name.trim() !== "") files.add(name.trim());
		}
		const oldest = own.at(-1);
		const parent =
			oldest === undefined
				? undefined
				: await this.#run(["git", "rev-parse", "--verify", "--quiet", `${oldest}^`], top, QUICK, context);
		const before = parent === undefined ? head : parent.code === 0 ? parent.out.trim() : "";
		return { files: [...files].sort(), before };
	}

	/** What `files` have become since the commit `before`, as a patch. */
	async patch(top: string, { before, files }: Change, context: Context): Promise<string> {
		if (files.length === 0) return "";
		// More names than a command line takes help nobody.
		const done = await this.#run(["/bin/sh", "-c", PATCH, "sh", before, ...files.slice(0, 300)], top, SLOW, context);
		if (done.code !== 0) throw failed(done);
		return done.out;
	}

	async #differs(top: string, context: Context) {
		const done = await this.#run(["/bin/sh", "-c", DIFFERS], top, SLOW, context);
		if (done.code !== 0) throw failed(done);
		const end = done.out.indexOf("\n");
		return { head: done.out.slice(0, end), entries: entriesOf(done.out.slice(end + 1)) };
	}

	/** The files of a commit, as `fingerprint` would name them; `""` where there is no such commit. */
	async committed(top: string, commit: string, context: Context): Promise<string> {
		const asked = ["git", "rev-parse", "--verify", "--quiet", "--end-of-options", `${commit}^{tree}`];
		const done = await this.#run(asked, top, QUICK, context);
		return done.code === 0 ? done.out.trim() : "";
	}

	/** Calls `changed` whenever something in the checkout may have; `undefined` where the machine can't tell. */
	async watch(top: string, changed: () => void, context: Context): Promise<(() => Promise<void>) | undefined> {
		const started = await this.#env.watch(
			[{ path: top, recursive: true, exclude: { names: UNWATCHED } }],
			changed,
			context,
		);
		return started.ok ? () => started.value.stop(context) : undefined;
	}

	/** The commands the files in `folder` suggest. */
	async suggested(folder: string, context: Context): Promise<string[]> {
		const read = async (name: string) => {
			const file = await this.#env.readTextFile(`${folder}/${name}`, context);
			return file.ok ? file.value : undefined;
		};
		const [packageJson, makefile, locks] = await Promise.all([
			read("package.json"),
			read("Makefile"),
			Promise.all(
				LOCK_FILES.map(async (name) => {
					const there = await this.#env.exists(`${folder}/${name}`, context);
					return there.ok && there.value ? [name] : [];
				}),
			),
		]);
		return suggested({ packageJson, makefile, locks: locks.flat() });
	}

	/** Runs `command` in `folder` through the shell, as the agent's own would run; a stop rejects. */
	async command(command: string, folder: string, context: Context): Promise<Result> {
		const from = Date.now();
		let output = "";
		const done = await this.#env.exec(
			command,
			{
				cwd: folder,
				timeout: COMMAND_MAX,
				onOutput: (text) => {
					output += text;
					if (output.length > 20 * OUTPUT_KEPT) output = output.slice(-10 * OUTPUT_KEPT);
				},
			},
			context,
		);
		context.abortSignal?.throwIfAborted();
		const exit = done.ok ? done.value.exitCode : null;
		const why = done.ok
			? ""
			: done.error.code === "timeout"
				? `\nStopped after ${COMMAND_MAX / 60} minutes.`
				: `\n${done.error.message}`;
		return {
			command,
			state: exit === 0 ? "passed" : "failed",
			exit,
			output: `${endOf(output)}${why}`.trimStart(),
			took: Date.now() - from,
		};
	}

	#run(argv: readonly string[], cwd: string, timeout: number, context: Context) {
		return run(this.#env, argv, { cwd, timeout, env: ENV }, context);
	}
}
