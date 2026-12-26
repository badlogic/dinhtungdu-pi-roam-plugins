// The machine a session works on, for this plugin: its folders there, the program that does the driving put there once
// for each version of it, and a word handed to that program. Server code: it checks no caller.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pluginFile } from "@earendil-works/chord/plugins";
import type { Context, Ctx, PiRoamPrincipal, Reference, SessionId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { ExecutionEnv, Things } from "@earendil-works/pi-roam/v1/server";
import { type MachineKeep, reachMachine, scratchRootOf } from "@earendil-works/pi-roam/v1/server/environments";
import { locationOf, ProgramError, run } from "./where.ts";

const HANDS = [
	"apart.ts",
	"browser.ts",
	"film.ts",
	"page.ts",
	"processes.ts",
	"run.ts",
	"screen.ts",
	"shapes.ts",
	"terminal.ts",
	"main.ts",
];
/** The first Node that reads TypeScript as it is and has SQLite in it. */
const NODE = [22, 18] as const;
const QUIET = "--disable-warning=ExperimentalWarning";

export type Machine = {
	readonly id: MachineId;
	readonly env: ExecutionEnv;
	/** Pi's own data there, which nothing under test may read. */
	readonly hidden: readonly string[];
	/** Where runs are kept, one folder for each. */
	readonly runs: string;
	/** The driving program with its Node, as the beginning of a command. */
	readonly program: readonly string[];
};
export type Place = {
	readonly machine: MachineId;
	readonly folder: string;
	/** The repository, the same for all its worktrees, and the folder below its top. */
	readonly repository: string;
	readonly below: string;
};
type Reach = { readonly things: Reference<typeof Things>; readonly keep: MachineKeep };

/** The program's files, read once for each load of the plugin. */
let hands: Promise<{ readonly name: string; readonly files: readonly (readonly [string, string])[] }> | undefined;
const readHands = async () => {
	const files = await Promise.all(
		HANDS.map(async (name) => [name, await readFile(pluginFile(`hands/${name}`), "utf8")] as const),
	);
	const hash = createHash("sha256").update(JSON.stringify(files)).digest("hex").slice(0, 12);
	return { name: `hands-${hash}`, files };
};

/** The machine `session` reaches by `id`, ready for driving; it throws, in words, where that can't be. */
export async function machineOf(
	{ things, keep }: Reach,
	session: SessionId,
	id: MachineId,
	context: Context,
): Promise<Machine> {
	const host = await reachMachine(things, keep, session, id, context);
	if (host === undefined) throw new ProgramError("The machine this session works on can't be reached now.");
	if (host.platform === "windows") throw new ProgramError("Apps can't be started on Windows machines yet.");
	const { env } = host;
	const home = `${scratchRootOf(host)}/drive`;
	hands ??= readHands();
	const { name, files } = await hands;
	const folder = `${home}/${name}`;
	// Written last, so that where it is, all are.
	const main = `${folder}/main.ts`;
	const there = await env.exists(main, context);
	if (!there.ok || !there.value) {
		const made = await env.createDir(folder, { recursive: true }, context);
		if (!made.ok) throw new ProgramError(made.error.message);
		for (const [file, text] of files) {
			const written = await env.writeFile(`${folder}/${file}`, text, context);
			if (!written.ok) throw new ProgramError(written.error.message);
		}
	}
	const node = await nodeOn(env, context);
	return { id, env, hidden: host.hidden, runs: `${home}/runs`, program: [node, QUIET, main] };
}

/** Pi's own Node on its own machine, else the one of the machine's PATH. */
async function nodeOn(env: ExecutionEnv, context: Context): Promise<string> {
	const seen: string[] = [];
	for (const node of [process.execPath, "node"]) {
		const asked = await run(
			env,
			[node, "-p", "process.versions.node"],
			{ cwd: "/", timeout: 20, env: {} },
			context,
		).catch(() => undefined);
		const version = asked?.code === 0 ? asked.out.trim() : "";
		const [major = 0, minor = 0] = version.split(".").map(Number);
		if (major > NODE[0] || (major === NODE[0] && minor >= NODE[1])) return node;
		if (version !== "") seen.push(version);
	}
	const has = seen.length === 0 ? "it has none" : `it has ${seen.join(" and ")}`;
	throw new ProgramError(`Driving an app needs Node ${NODE.join(".")} or newer on the session's machine, and ${has}.`);
}

/** Where the session works, and which project that is. */
export async function placeOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>, reach: Reach): Promise<Place> {
	const at = await locationOf(session, ctx);
	if (at === null) throw new ProgramError("This session works in no folder, so there is no project to start.");
	const host = await reachMachine(reach.things, reach.keep, session, at.machine, ctx);
	if (host === undefined) throw new ProgramError("The machine this session works on can't be reached now.");
	const asked = await run(
		host.env,
		["git", "rev-parse", "--path-format=absolute", "--git-common-dir", "--show-prefix"],
		{ cwd: at.folder, timeout: 30, env: { LC_ALL: "C" } },
		ctx,
	);
	const [repository = "", prefix = ""] = asked.code === 0 ? asked.out.split("\n") : [];
	return {
		machine: at.machine,
		folder: at.folder,
		repository: repository || at.folder,
		below: prefix.replace(/\/$/, ""),
	};
}

/** Has the program do one thing to its end, and answers what it printed. */
export async function told(on: Machine, words: readonly string[], seconds: number, context: Context): Promise<string> {
	const done = await run(on.env, [...on.program, ...words], { cwd: "/", timeout: seconds, env: {} }, context);
	if (done.code !== 0)
		throw new ProgramError(done.err.split("\n").findLast((line) => /Error: /.test(line)) ?? "It ended.");
	return done.out;
}
