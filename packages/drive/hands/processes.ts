// Whose a process is, and its end. Ours are known by the run's own throwaway folder (in their command or as the folder
// they work in), by who started whom and by their group, and each by its number together with its start, as numbers are
// given again. Never by a program's name.
import { execFile } from "node:child_process";

export type Process = {
	readonly pid: number;
	readonly parent: number;
	readonly group: number;
	readonly since: string;
	readonly args: string;
};
export type Known = { readonly pid: number; readonly since: string };

const LINE = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\d{4})\s?(.*)$/;

/** What a small program printed, `""` where it isn't there or fails. */
export const printed = (program: string, args: readonly string[]): Promise<string> =>
	new Promise((resolve) => {
		execFile(
			program,
			args,
			{ maxBuffer: 64 << 20, timeout: 15_000, env: { PATH: `${process.env.PATH}:/usr/sbin:/sbin`, LC_ALL: "C" } },
			(_error, out) => resolve(String(out)),
		);
	});

/** A command of several lines is several lines here too: what follows its first belongs to it. */
export function processesIn(text: string): Process[] {
	const all: { pid: number; parent: number; group: number; since: string; args: string }[] = [];
	for (const line of text.split("\n")) {
		const found = LINE.exec(line);
		const last = all.at(-1);
		if (found !== null) {
			const [, pid, parent, group, since = "", args = ""] = found;
			all.push({ pid: Number(pid), parent: Number(parent), group: Number(group), since, args });
		} else if (last !== undefined) last.args += `\n${line}`;
	}
	return all;
}
export const processes = async () => processesIn(await printed("ps", ["-Awwo", "pid=,ppid=,pgid=,lstart=,args="]));

/** Of `all`, those that are ours: known before, in the folder, or begun by one of them. Never `not`, nor what began it. */
export function oursOf(
	all: readonly Process[],
	known: readonly Known[],
	folder: string,
	at: ReadonlySet<number>,
	not: number,
): Process[] {
	const spared = new Set([0, 1]);
	for (let one = all.find(({ pid }) => pid === not); one !== undefined && !spared.has(one.pid); ) {
		spared.add(one.pid);
		const { parent } = one;
		one = all.find(({ pid }) => pid === parent);
	}
	const before = new Map(known.map(({ pid, since }) => [pid, since]));
	const ours = new Map<number, Process>();
	const led = new Set<number>();
	const add = (one: Process) => {
		ours.set(one.pid, one);
		if (one.pid === one.group) led.add(one.pid);
	};
	const alive = all.filter(({ pid, args }) => !spared.has(pid) && !args.endsWith("<defunct>"));
	for (const one of alive)
		if (before.get(one.pid) === one.since || at.has(one.pid) || one.args.includes(folder)) add(one);
	for (let grew = true; grew; ) {
		grew = false;
		for (const one of alive)
			if (!ours.has(one.pid) && (ours.has(one.parent) || led.has(one.group))) {
				add(one);
				grew = true;
			}
	}
	return [...ours.values()];
}

/** Reads `lsof -Fpn`: each process with the names it holds. */
function heldIn(text: string): { pid: number; name: string }[] {
	let pid = 0;
	const held: { pid: number; name: string }[] = [];
	for (const line of text.split("\n")) {
		if (line.startsWith("p")) pid = Number(line.slice(1));
		else if (line.startsWith("n")) held.push({ pid, name: line.slice(1) });
	}
	return held;
}

/** Who listens on which port of this machine. */
export const listening = async (): Promise<{ pid: number; port: number }[]> =>
	heldIn(await printed("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fpn"])).flatMap(({ pid, name }) => {
		const port = Number(name.slice(name.lastIndexOf(":") + 1));
		return Number.isInteger(port) ? [{ pid, port }] : [];
	});

/** The processes that work in `folder`. */
const workingIn = async (folder: string): Promise<Set<number>> =>
	new Set(
		heldIn(await printed("lsof", ["-a", "-d", "cwd", "-u", String(process.getuid?.() ?? 0), "-Fpn"]))
			.filter(({ name }) => name === folder || name.startsWith(`${folder}/`))
			.map(({ pid }) => pid),
	);

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const signal = (pid: number, name: "SIGTERM" | "SIGKILL") => {
	try {
		process.kill(pid, name);
	} catch {
		// Gone already.
	}
};

/** Ends all that is ours, first asked, then made to, and answers how many are left: none, or something is wrong. */
export async function endAll(folder: string, known: readonly Known[]): Promise<number> {
	let all: readonly Known[] = known;
	let left: Process[] = [];
	const from = Date.now();
	for (let round = 0; round < 12; round++) {
		left = oursOf(await processes(), all, folder, await workingIn(folder), process.pid);
		if (left.length === 0) return 0;
		all = [...all, ...left];
		for (const { pid } of left) signal(pid, Date.now() - from < 1_500 ? "SIGTERM" : "SIGKILL");
		await pause(round < 3 ? 250 : 500);
	}
	return left.length;
}

/** Follows what is ours while a run goes on, so that what leaves its starter and its folder is still known at the end. */
export class Follower {
	readonly #folder: string;
	readonly #changed: (known: readonly Known[]) => void;
	#known = new Map<number, string>();
	#timer: ReturnType<typeof setTimeout> | undefined;

	constructor(folder: string, changed: (known: readonly Known[]) => void) {
		this.#folder = folder;
		this.#changed = changed;
	}

	get known(): Known[] {
		return [...this.#known].map(([pid, since]) => ({ pid, since }));
	}

	begins(pid: number | undefined): void {
		if (pid !== undefined) void this.look(new Set([pid]));
	}

	async look(also: ReadonlySet<number> = new Set()): Promise<Process[]> {
		const ours = oursOf(await processes(), this.known, this.#folder, also, process.pid);
		const next = new Map(ours.map(({ pid, since }) => [pid, since]));
		const isNew = next.size !== this.#known.size || [...next].some(([pid, since]) => this.#known.get(pid) !== since);
		this.#known = next;
		if (isNew) this.#changed(this.known);
		return ours;
	}

	follow(): void {
		this.#timer = setTimeout(() => {
			void this.look().finally(() => {
				if (this.#timer !== undefined) this.follow();
			});
		}, 700);
	}

	close(): void {
		clearTimeout(this.#timer);
		this.#timer = undefined;
	}
}
