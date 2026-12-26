// The driving program begun by itself, as Pi begins it, for the tests: a run of a project, steps given to it, its ends,
// and what of it is left on this machine.
import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { browserOn } from "../hands/browser.ts";
import { processes } from "../hands/processes.ts";
import type { Alive } from "../hands/run.ts";
import type { Doctor, Plan, Run, Spec, Step, Went } from "../hands/shapes.ts";

const MAIN = fileURLToPath(new URL("../hands/main.ts", import.meta.url));
export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Why what needs a browser is skipped: as the page tests, these run only when asked. */
export const SKIP: string | false =
	process.env.PI_ROAM_BROWSER_TESTS !== "1"
		? "they start apps and browsers: only when asked (PI_ROAM_BROWSER_TESTS=1)"
		: browserOn(homedir()) === undefined
			? "no Chromium on this machine"
			: false;

export const planned = (surface: Plan["surface"], more: Partial<Plan> = {}): Plan => ({
	surface,
	folder: "",
	prepare: [],
	run: [],
	env: {},
	open: surface === "web" || surface === "service" ? "/" : "",
	shows: "",
	...more,
});

const node = (args: readonly string[]) =>
	new Promise<string>((resolve, reject) => {
		execFile(process.execPath, [MAIN, ...args], { maxBuffer: 32 << 20 }, (error, out) =>
			error === null ? resolve(out) : reject(error),
		);
	});

/** A place for runs, as Pi keeps one on each machine. */
export async function runsIn() {
	const root = await realpath(await mkdtemp(join(tmpdir(), "runs-")));
	let count = 0;
	return {
		root,
		sweep: () => node(["sweep", root]),
		gone: () => rm(root, { recursive: true, force: true }),
		begin: (folder: string, plan: Plan, more: Partial<Spec> = {}) =>
			begin(root, `run-${++count}`, folder, plan, more),
	};
}

async function begin(root: string, run: string, folder: string, plan: Plan, more: Partial<Spec>) {
	const kept = join(root, run);
	const spec: Spec = {
		run,
		kept,
		folder,
		plan,
		at: "",
		size: "phone",
		theme: "light",
		hidden: [],
		idle: 60_000,
		long: 120_000,
		...more,
	};
	await mkdir(kept, { recursive: true });
	await writeFile(join(kept, "spec.json"), JSON.stringify(spec));
	const front = spawn(process.execPath, [MAIN, "front", kept], {
		stdio: ["ignore", "pipe", "inherit"],
		detached: true,
	});
	const over = new Promise<void>((resolve) => front.on("exit", () => resolve()));
	const said = Promise.withResolvers<{ ready?: Doctor; screen?: string[]; failed?: string }>();
	let rest = "";
	front.stdout.setEncoding("utf8").on("data", (text: string) => {
		const lines = (rest + text).split("\n");
		rest = lines.pop() ?? "";
		for (const line of lines.filter((one) => one.startsWith("{"))) {
			const words = JSON.parse(line);
			if ("ready" in words || "failed" in words) said.resolve(words);
		}
	});
	void over.then(() => said.resolve({ failed: "it ended" }));
	const alive = async (): Promise<Alive> => {
		for (;;) {
			const text = await readFile(join(kept, "alive.json"), "utf8").catch(() => "");
			if (text !== "") return JSON.parse(text);
			await pause(20);
		}
	};
	return {
		kept,
		front: front.pid as number,
		said: said.promise,
		over,
		alive,
		use: async (steps: readonly Step[]) =>
			JSON.parse(await node(["say", kept, JSON.stringify({ steps })])) as { steps: Went[]; screen: string[] },
		stop: async () => JSON.parse(await node(["say", kept, '{"stop":true}'])) as Run,
		record: async () => JSON.parse(await readFile(join(kept, "record.json"), "utf8")) as Run,
		/** What of the run `before` describes is still there: its processes and its folder. */
		left: async ({ work, known, holder }: Alive) => {
			const were = new Map([...known, holder].map(({ pid, since }) => [pid, since]));
			const still = (await processes()).filter(
				({ pid, since, args }) => were.get(pid) === since || args.includes(work),
			);
			return [...still.map(({ args }) => args), ...(existsSync(work) ? [work] : [])];
		},
	};
}
export type ByHand = Awaited<ReturnType<typeof begin>>;
