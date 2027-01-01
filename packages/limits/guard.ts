// Follows what each running command started, so that all of it can be ended: Pi ends a command's own process group, and
// what left that group (a test's browser, a server of its own) or lost its starter would stay. It looks now and then
// while the command runs, as nothing says afterwards whose a process was.
import { BACKGROUND_CONTEXT, reportError, withAbortSignal } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { LIST, type Process, processesIn, strays, treeOf } from "./processes.ts";

/** When it looks after a start (ms), then every `LATER`; and once more this long before the limit. */
const SOON = [300, 1_000, 2_000, 4_000];
const LATER = 5_000;
const BEFORE = 500;
/** How often it looks after what a command left in the background (ms). */
const LEFT = Number(process.env.LIMITS_LEFT_MS ?? 60_000);
/** How long one look or one end may take (s). */
const WITHIN = 10;

type Watched = {
	known: Process[];
	/** What began each process, as it was when it was first seen. */
	readonly starters: Map<number, string>;
	readonly stop: () => void;
	readonly env: Promise<ExecutionEnv | undefined>;
};

export class Guard {
	readonly #all = new Map<string, Watched>();
	/** What went on in the background, with when it is looked at next. */
	readonly #left = new Map<Watched, ReturnType<typeof setTimeout>>();

	/** Follows the command with `mark`, which ends in `seconds` at most. */
	watch(mark: string, seconds: number, env: Promise<ExecutionEnv | undefined>): void {
		const from = Date.now();
		let timer: ReturnType<typeof setTimeout> | undefined;
		let over = false;
		const one: Watched = {
			known: [],
			starters: new Map(),
			env,
			stop: () => {
				over = true;
				clearTimeout(timer);
			},
		};
		// Watched again as the call wakes (it was parked): the earlier watch goes.
		this.#forget(mark);
		this.#all.set(mark, one);
		const last = seconds * 1_000 - BEFORE;
		const next = () => {
			const gone = Date.now() - from;
			const at = SOON.find((when) => when > gone) ?? gone + LATER;
			return Math.max(50, (gone < last ? Math.min(at, last) : at) - gone);
		};
		const look = async () => {
			try {
				const on = await env;
				if (on === undefined) return;
				const all = await listed(on);
				const found = treeOf(all, mark, one.known);
				if (!over) one.known = found;
				for (const { pid, parent } of found) {
					const starter = all.find((other) => other.pid === parent);
					if (starter !== undefined && parent !== 1 && !one.starters.has(pid)) one.starters.set(pid, starter.args);
				}
			} catch (error) {
				reportError("limits: looking at what a command started", error);
			}
			if (!over) timer = setTimeout(() => void look(), next());
		};
		timer = setTimeout(() => void look(), next());
	}

	/** The command came to its end by itself: what it left in the background stays, but for a test's browser without its test. */
	done(mark: string): void {
		const one = this.#all.get(mark);
		this.#forget(mark);
		if (one === undefined || one.known.length === 0) return;
		const look = async () => {
			try {
				const env = await one.env;
				if (env === undefined) return;
				one.known = treeOf(await listed(env), mark, one.known);
				await kill(env, strays(one.known, one.starters));
			} catch (error) {
				reportError("limits: looking at what a command left", error);
			}
			if (one.known.length > 0) this.#left.set(one, setTimeout(() => void look(), LEFT).unref());
			else this.#left.delete(one);
		};
		this.#left.set(
			one,
			setTimeout(() => void look(), 0),
		);
	}

	close(): void {
		for (const mark of [...this.#all.keys()]) this.#forget(mark);
		for (const timer of this.#left.values()) clearTimeout(timer);
		this.#left.clear();
	}

	#forget(mark: string): void {
		this.#all.get(mark)?.stop();
		this.#all.delete(mark);
	}

	/** Ends every command that still runs. */
	async endAll(): Promise<void> {
		await Promise.all([...this.#all.keys()].map((mark) => this.end(mark)));
	}

	/** Ends what is left of the command with `mark`, and answers how many processes that were. */
	async end(mark: string): Promise<number> {
		const one = this.#all.get(mark);
		this.#forget(mark);
		if (one === undefined) return 0;
		try {
			const env = await one.env;
			if (env === undefined) return 0;
			let known = one.known;
			let count = 0;
			// What starts another while it is ended is met the second time.
			for (let round = 0; round < 3; round++) {
				const left = treeOf(await listed(env), mark, known).filter(({ args }) => !args.endsWith("<defunct>"));
				if (left.length === 0) break;
				count = Math.max(count, left.length);
				known = [...known, ...left];
				await kill(env, left);
			}
			return count;
		} catch (error) {
			reportError("limits: ending what a command started", error);
			return 0;
		}
	}
}

const soon = () => withAbortSignal(AbortSignal.timeout(WITHIN * 1_000), BACKGROUND_CONTEXT);

async function kill(env: ExecutionEnv, those: readonly Process[]): Promise<void> {
	if (those.length === 0) return;
	await env.exec(["kill", "-9", ...those.map(({ pid }) => String(pid))], { timeout: WITHIN }, soon());
}

async function listed(env: ExecutionEnv): Promise<Process[]> {
	let printed = "";
	const done = await env.exec(
		LIST,
		{
			timeout: WITHIN,
			env: { LC_ALL: "C" },
			onOutput: (text) => {
				printed += text;
			},
		},
		soon(),
	);
	if (!done.ok) throw done.error;
	return processesIn(printed);
}
