// What a command started, out of a list of all processes: its shell is known by a mark in its last line, and the rest by
// who started whom and which process group they lead. A process counts as the same only with the same start, as numbers
// are given again. Values in, values out.

export type Process = {
	readonly pid: number;
	readonly parent: number;
	readonly group: number;
	readonly since: string;
	readonly args: string;
};

/** Lists every process, on macOS and Linux. */
export const LIST = ["ps", "-Awwo", "pid=,ppid=,pgid=,lstart=,args="] as const;

const LINE = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\d{4})\s?(.*)$/;

/** A command of several lines is several lines here too: what follows its first belongs to it. */
export function processesIn(printed: string): Process[] {
	const all: { pid: number; parent: number; group: number; since: string; args: string }[] = [];
	for (const line of printed.split("\n")) {
		const found = LINE.exec(line);
		if (found === null) {
			const last = all.at(-1);
			if (last !== undefined) last.args += `\n${line}`;
			continue;
		}
		const [, pid, parent, group, since = "", args = ""] = found;
		all.push({ pid: Number(pid), parent: Number(parent), group: Number(group), since, args });
	}
	return all;
}

/** The mark of one call, as a comment behind its command: what is shown of it and its line numbers stay as they are. */
export const marked = (command: string, mark: string): string => `${command}\n# ${mark}`;

/** Of `all`, those of the command with `mark`: also those `known` before whose starter is gone. */
export function treeOf(all: readonly Process[], mark: string, known: readonly Process[] = []): Process[] {
	const before = new Map(known.map((one) => [one.pid, one.since]));
	const ours = new Map<number, Process>();
	for (const one of all)
		if (before.get(one.pid) === one.since || one.args.trimEnd().endsWith(`# ${mark}`)) ours.set(one.pid, one);
	// A group is a command's own only where one of its processes leads it.
	const led = new Set([...known, ...ours.values()].filter(({ pid, group }) => pid === group).map(({ pid }) => pid));
	for (let grew = true; grew; ) {
		grew = false;
		for (const one of all) {
			if (ours.has(one.pid) || !(ours.has(one.parent) || led.has(one.group))) continue;
			ours.set(one.pid, one);
			if (one.pid === one.group) led.add(one.pid);
			grew = true;
		}
	}
	return [...ours.values()].filter(({ pid }) => pid > 1);
}

const BROWSER = /headless/i;
const SHELL = /^(\S*\/)?-?(ba|z|da|k|)sh(\s|$)/;

/** Test browsers among `ours` whose test is gone. One a shell began itself was meant to stay. `starters`: what began each. */
export const strays = (ours: readonly Process[], starters: ReadonlyMap<number, string>): Process[] =>
	ours.filter(({ pid, parent, args }) => {
		const starter = starters.get(pid);
		return parent === 1 && BROWSER.test(args) && starter !== undefined && !SHELL.test(starter);
	});
