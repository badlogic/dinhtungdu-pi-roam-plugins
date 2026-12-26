// A real terminal, as a person has one: a shell behind the run's walls, with a screen, keys and a prompt. The system's
// own `script` gives the terminal, so nothing has to be installed. Pi's own terminals are the person's, with their
// settings and home, and no plugin can open one.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Screen } from "./screen.ts";

export const COLS = 92;
export const ROWS = 30;
/** How the shell says that a command ended, and with what. */
const ENDED = /^133;D;(\d+)$/;
/** A program that says nothing for so long waits for an answer (ms). */
const QUIET = 1_200;

const KEYS: Readonly<Record<string, string>> = {
	Enter: "\r",
	Tab: "\t",
	Escape: "\x1b",
	Backspace: "\x7f",
	Delete: "\x1b[3~",
	Space: " ",
	ArrowUp: "\x1b[A",
	ArrowDown: "\x1b[B",
	ArrowRight: "\x1b[C",
	ArrowLeft: "\x1b[D",
	Home: "\x1b[H",
	End: "\x1b[F",
	PageUp: "\x1b[5~",
	PageDown: "\x1b[6~",
	"Shift+Tab": "\x1b[Z",
};

/** What a terminal is sent for a key called as on a keyboard; `undefined`: it has no such key. */
export function bytesOf(key: string, application = false): string | undefined {
	const known = KEYS[key];
	if (known !== undefined) return application && key.startsWith("Arrow") ? known.replace("[", "O") : known;
	const [, letter] = /^(?:Control|Ctrl)\+([A-Za-z@[\\\]^_])$/.exec(key) ?? [];
	if (letter !== undefined) return String.fromCharCode(letter.toUpperCase().charCodeAt(0) & 31);
	const [, meta] = /^(?:Alt|Option)\+(.)$/u.exec(key) ?? [];
	if (meta !== undefined) return `\x1b${meta}`;
	return [...key].length === 1 ? key : undefined;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type Ended = { readonly code: number | null; readonly output: string };

export class Terminal {
	readonly #screen: Screen;
	readonly #child: ChildProcess;
	#changed = Date.now();
	/** How often a command came to its end, the prompt before the first included, and how the last did. */
	#ends = 0;
	#code = 0;
	closed = false;

	private constructor(child: ChildProcess, hears: () => void) {
		this.#child = child;
		this.#screen = new Screen(COLS, ROWS, (words) => {
			const [, code] = ENDED.exec(words) ?? [];
			if (code === undefined) return;
			this.#ends++;
			this.#code = Number(code);
		});
		child.stdout?.setEncoding("utf8").on("data", (text: string) => {
			this.#changed = Date.now();
			this.#screen.write(text);
			hears();
		});
		child.on("exit", () => {
			this.closed = true;
			hears();
		});
		child.stdin?.on("error", () => undefined);
	}

	/** Opens one in `cwd`; `around` puts the shell behind the walls, `begun` hears its process. */
	static async open(
		cwd: string,
		work: string,
		env: Readonly<Record<string, string>>,
		around: (command: readonly string[]) => readonly string[],
		begun: (pid: number | undefined) => void,
		hears: () => void,
	): Promise<Terminal> {
		const start = join(work, "shell");
		const bash = existsSync("/bin/bash");
		const mark = bash ? "\\[\x1b]133;D;$?\x07\\]" : "\x1b]133;D;$?\x07";
		await writeFile(start, `PS1='${mark}$ '\nPS2='> '\nunset HISTFILE\nset +o history 2>/dev/null\n`);
		const shell = bash ? ["/bin/bash", "--noprofile", "--rcfile", start, "-i"] : ["/bin/sh", "-i"];
		const size = `stty cols ${COLS} rows ${ROWS}`;
		const inside = ["/bin/sh", "-c", `${size}; exec "$@"`, "sh", ...around(shell)];
		const script =
			process.platform === "darwin"
				? ["script", "-q", "/dev/null", ...inside]
				: ["script", "-qec", inside.map((word) => `'${word.replaceAll("'", "'\\''")}'`).join(" "), "/dev/null"];
		// `script` takes no socket for its input, which is what Node gives; `cat` makes a plain pipe of it.
		const child = spawn("/bin/sh", ["-c", 'cat | exec "$@"', "sh", ...script], {
			cwd,
			env: { ...env, ENV: start, BASH_SILENCE_DEPRECATION_WARNING: "1" },
			stdio: ["pipe", "pipe", "ignore"],
			detached: true,
		});
		child.on("error", () => undefined);
		begun(child.pid);
		const opened = new Terminal(child, hears);
		for (let from = Date.now(); opened.#ends === 0 && !opened.closed && Date.now() - from < 10_000; ) await pause(25);
		if (opened.#ends === 0) throw new Error("No terminal opened on this machine: its `script` program is missing.");
		return opened;
	}

	/** Whether the prompt waits for a command. */
	get #waiting(): boolean {
		return this.#ends > this.#begun;
	}
	#begun = 0;

	lines = (all = false) => this.#screen.lines(all);
	html = () => this.#screen.html();

	/** Types it letter by letter, so that a film shows it. */
	async type(text: string): Promise<void> {
		for (const char of text) {
			this.#child.stdin?.write(char === "\n" ? "\r" : char);
			await pause(text.length > 80 ? 4 : 22);
		}
		await this.quiet(200, 2_000);
	}

	async key(key: string): Promise<boolean> {
		const bytes = bytesOf(key, this.#screen.application);
		if (bytes === undefined) return false;
		this.#child.stdin?.write(bytes);
		await this.quiet(250, 4_000);
		return true;
	}

	/** Waits until nothing was written for `ms`, `most` at the longest. */
	async quiet(ms: number, most: number): Promise<void> {
		const from = Date.now();
		do await pause(40);
		while (Date.now() - Math.max(this.#changed, from) < ms && Date.now() - from < most && !this.closed);
	}

	/** Runs a command as typed, until it ends, `within` ms are over or it waits for an answer; `null`: it goes on. */
	async run(command: string, within: number): Promise<Ended> {
		if (!this.#waiting)
			throw new Error(
				"A program still runs in the terminal. Answer it with type and keys, or end it with the keys Control+C.",
			);
		const before = this.lines(true).length;
		await this.type(command);
		this.#begun = this.#ends;
		this.#child.stdin?.write("\r");
		return this.#end(before, within);
	}

	/** Waits for the command under way after keys or words were given to it. */
	async #end(before: number, within: number): Promise<Ended> {
		const from = Date.now();
		// A first word may take long; once there was one, silence means it waits for an answer.
		while (!this.#waiting && !this.closed && Date.now() - from < within) {
			await pause(40);
			const quiet = Date.now() - this.#changed;
			if (this.lines(true).length > before && quiet > QUIET && Date.now() - from > QUIET && this.#asks()) break;
		}
		await this.quiet(60, 500);
		const lines = this.lines(true).slice(Math.max(0, before));
		if (this.#waiting && /^\$ ?$/.test(lines.at(-1) ?? "")) lines.pop();
		return { code: this.#waiting ? this.#code : null, output: lines.join("\n") };
	}

	/** Whether its last line reads like a question, or it holds the whole screen. */
	#asks(): boolean {
		return this.#screen.application || !this.#screen.cursor || /[?:>)\]❯›]\s*\S*$/.test(this.lines().at(-1) ?? "");
	}

	/** The state of the command that was last begun: `null` while it goes on. */
	get code(): number | null {
		return this.#waiting ? this.#code : null;
	}
}
