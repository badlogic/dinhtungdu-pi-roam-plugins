// What git and the disk say of a piece's copy of the project, and a landed piece taken back in a copy of its own. Every
// command is git itself; nothing here moves a branch or rewrites a commit.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import type { Task } from "./contract.ts";
import { run } from "./where.ts";

type At = { readonly env: ExecutionEnv; readonly folder: string };
const FEW = 40;

const git = ({ env, folder }: At, args: readonly string[], ctx: Context, timeout?: number) =>
	run(
		env,
		["git", "-c", "core.quotepath=off", ...args],
		{ cwd: folder, ...(timeout === undefined ? {} : { timeout }) },
		ctx,
	);
const lines = (out: string) => out.split("\n").filter((line) => line.trim() !== "");

/** The commit the copy is at; `""` where there is none. */
export async function headOf(at: At, ctx: Context): Promise<string> {
	const { code, out } = await git(at, ["rev-parse", "HEAD"], ctx);
	return code === 0 ? out.trim() : "";
}

/** What was changed and not committed. */
export async function uncommitted(at: At, ctx: Context): Promise<string[]> {
	const { code, out } = await git(at, ["--no-optional-locks", "status", "--porcelain", "--no-renames"], ctx);
	return code === 0
		? lines(out)
				.map((line) => line.slice(3))
				.slice(0, FEW)
		: [];
}

/** When one of `files` last changed, or the newest commit was made (epoch ms), whichever is later. */
export async function touched({ env, folder }: At, files: readonly string[], ctx: Context): Promise<number> {
	const { out } = await git({ env, folder }, ["log", "-1", "--format=%ct"], ctx);
	const dates = await Promise.all(
		files.slice(0, 20).map(async (file) => {
			const info = await env.fileInfo(`${folder}/${file}`, ctx);
			return info.ok ? info.value.mtimeMs : 0;
		}),
	);
	return Math.round(Math.max(Number(out.trim()) * 1000 || 0, ...dates));
}

/** The files as they are, in one line: another one once a commit or a file changed. `""` without a repository. */
export async function printOf(at: At, ctx: Context): Promise<string> {
	const head = await headOf(at, ctx);
	if (head === "") return "";
	const files = await uncommitted(at, ctx);
	return [head, await touched(at, files, ctx), ...files].join("|").slice(0, 4_000);
}

/** The commits of a piece and the files they changed: those on the main branch, and those its copy still has alone. */
export async function made(at: At, landed: Task["landed"], ahead: number, ctx: Context) {
	const ranges = [
		...landed.map(({ commit, commits }) => `${commit}~${commits}..${commit}`),
		...(ahead > 0 ? [`HEAD~${ahead}..HEAD`] : []),
	];
	const [commits, files] = [[] as string[], new Set<string>()];
	for (const range of ranges) {
		const said = await git(at, ["log", "--reverse", "--format=%h %s", range], ctx);
		if (said.code === 0) commits.push(...lines(said.out));
		const changed = await git(
			at,
			["diff", "--name-status", "--no-renames", range.replace("..", " ")].flatMap((one) => one.split(" ")),
			ctx,
		);
		if (changed.code === 0) for (const line of lines(changed.out)) files.add(line.replace("\t", " "));
	}
	return { commits: commits.slice(-FEW), files: [...files].slice(0, FEW) };
}

/**
 * Takes what `landed` back in the copy at `at`, as one new commit on top; the newest first. `false`, and the copy as it
 * was, where what came since stands in the way.
 */
export async function revert(at: At, landed: Task["landed"], title: string, ctx: Context): Promise<boolean> {
	const must = async (...args: string[]) => (await git(at, args, ctx, 120_000)).code === 0;
	const last = landed.at(-1);
	if (last === undefined) return false;
	// The main folder may be behind what is shared: then so is a copy made of it.
	if (
		!(await must("merge-base", "--is-ancestor", last.commit, "HEAD")) &&
		!(await must("merge", "--ff-only", last.commit))
	)
		return false;
	for (const { commit, commits } of landed.toReversed())
		if (!(await must("revert", "--no-commit", `${commit}~${commits}..${commit}`))) {
			await must("revert", "--abort");
			await must("reset", "--hard", "--quiet", "HEAD");
			return false;
		}
	const ids = landed.map(({ commit, commits }) => `${commit.slice(0, 10)} (${commits})`).join(", ");
	return must("commit", "--quiet", "-m", `Undo: ${title}`, "-m", `Takes back what landed up to ${ids}.`);
}
