// Git and the shell on a session's machine: which folder of which repository a session works in, the fingerprint of the
// files as they are, what the project's files suggest, and running a command. Nothing here knows a session or a person.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import type { Result } from "./contract.ts";
import { endOf, LOCK_FILES, OUTPUT_KEPT, suggested } from "./rules.ts";

/** What git or the machine could not do, in words a person reads. */
export class TreeError extends Error {}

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
git write-tree --missing-ok`;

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
		const done = await this.#run(["/bin/sh", "-c", FINGERPRINT], top, SLOW, context);
		const tree = done.out.trim();
		if (done.code === 0 && /^[0-9a-f]{40,64}$/.test(tree)) return tree;
		const words = done.err.split("\n").find((line) => /^(fatal|error): /.test(line)) ?? "Git failed.";
		throw new TreeError(words.replace(/^(fatal|error): /, ""));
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

	async #run(argv: readonly string[], cwd: string, timeout: number, context: Context) {
		let out = "";
		let err = "";
		const done = await this.#env.exec(
			argv,
			{
				cwd,
				timeout,
				env: ENV,
				onOutput: (text, _context, { stream }) => {
					if (stream === "stderr") err += text;
					else out += text;
				},
			},
			context,
		);
		if (done.ok) return { code: done.value.exitCode, out, err };
		context.abortSignal?.throwIfAborted();
		throw new TreeError(done.error.code === "timeout" ? "Git took too long." : done.error.message);
	}
}
