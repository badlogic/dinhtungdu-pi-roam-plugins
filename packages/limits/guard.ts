// Follows what each running command started, so that all of it can be ended: Pi ends a command's own process group, and
// what left that group (a test's browser, a server of its own) or lost its starter would stay. It looks now and then
// while the command runs, as nothing says afterwards whose a process was.
import { BACKGROUND_CONTEXT, reportError, withAbortSignal } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { LIST, type Process, processesIn, treeOf } from "./processes.ts";

/** When it looks after a start (ms), then every `LATER`; and once more this long before the limit. */
const SOON = [300, 1_000, 2_000, 4_000];
const LATER = 5_000;
const BEFORE = 500;
/** How long one look or one end may take (s). */
const WITHIN = 10;

type Watched = { known: Process[]; readonly stop: () => void; readonly env: Promise<ExecutionEnv | undefined> };

export class Guard {
	readonly #all = new Map<string, Watched>();

	/** Follows the command with `mark`, which ends in `seconds` at most. */
	watch(mark: string, seconds: number, env: Promise<ExecutionEnv | undefined>): void {
		const from = Date.now();
		let timer: ReturnType<typeof setTimeout> | undefined;
		let over = false;
		const one: Watched = {
			known: [],
			env,
			stop: () => {
				over = true;
				clearTimeout(timer);
			},
		};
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
				const found = treeOf(await listed(on), mark, one.known);
				if (!over) one.known = found;
			} catch (error) {
				reportError("limits: looking at what a command started", error);
			}
			if (!over) timer = setTimeout(() => void look(), next());
		};
		timer = setTimeout(() => void look(), next());
	}

	/** The command came to its end by itself: what it left in the background stays. */
	forget(mark: string): void {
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
		this.forget(mark);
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
				await env.exec(["kill", "-9", ...left.map(({ pid }) => String(pid))], { timeout: WITHIN }, soon());
			}
			return count;
		} catch (error) {
			reportError("limits: ending what a command started", error);
			return 0;
		}
	}
}

const soon = () => withAbortSignal(AbortSignal.timeout(WITHIN * 1_000), BACKGROUND_CONTEXT);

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
