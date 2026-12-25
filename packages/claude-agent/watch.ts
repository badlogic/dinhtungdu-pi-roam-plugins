// The Claude Code programs this process started, none of which outlives it. Each ends when it is told to; one whose
// starter was killed is ended by a shell that notices its pipe closing, as Pi does for the programs it starts itself
// (its environments plugin, `node-process.ts`).
import { type ChildProcess, spawn } from "node:child_process";
import type { SpawnedProcess, SpawnOptions } from "@anthropic-ai/claude-agent-sdk";

/** Told `+ <group>` and `- <group>`, a line each; ends every group still running once nobody can tell it any more. */
const WATCH = `running=" "
while read -r what group; do
	case "$what" in
		+) running="$running$group " ;;
		-) running=$(printf %s "$running" | sed "s/ $group / /") ;;
	esac
done
for group in $running; do kill -KILL -"$group" 2>/dev/null; done`;

/** How much of what a program complained about is kept. */
const COMPLAINT = 2000;
const GRACE = 500;

export class Programs {
	#watch: ChildProcess | undefined;
	readonly #running = new Set<ChildProcess>();

	/** Starts Claude Code as the SDK asks; `complained` hears what it writes beside its answers. */
	start({ command, args, cwd, env, signal }: SpawnOptions, complained: (text: string) => void): SpawnedProcess {
		// A group of its own, so that all of it can be ended.
		const child = spawn(command, args, { cwd, env, signal, stdio: "pipe", detached: true, windowsHide: true });
		this.#running.add(child);
		this.#tell("+", child.pid);
		let complaint = "";
		child.stderr.on("data", (some) => {
			complaint = `${complaint}${some}`.slice(-COMPLAINT);
			complained(complaint);
		});
		// The SDK hears of these too; without a listener here one would end this process.
		child.on("error", () => this.#ended(child));
		child.stdin.on("error", () => {});
		child.once("exit", () => this.#ended(child));
		return child;
	}

	/** Ends `program` at once, a moment left to it to write down what it has. */
	stop(program: SpawnedProcess | undefined): void {
		this.#end(program, "SIGTERM");
		setTimeout(() => this.kill(program), GRACE).unref();
	}

	/** Ends `program` before it can do anything more. */
	kill(program: SpawnedProcess | undefined): void {
		this.#end(program, "SIGKILL");
	}

	#end(program: SpawnedProcess | undefined, how: NodeJS.Signals): void {
		for (const child of this.#running) if (child === program) end(child, how);
	}

	/** Ends all of them now. */
	close(): void {
		for (const child of this.#running) end(child, "SIGKILL");
		this.#watch?.stdin?.end();
		this.#watch = undefined;
	}

	#ended(child: ChildProcess): void {
		if (this.#running.delete(child)) this.#tell("-", child.pid);
	}

	#tell(what: "+" | "-", group: number | undefined): void {
		if (group === undefined) return;
		if (this.#watch === undefined) {
			if (what === "-") return;
			this.#watch = spawn("/bin/sh", ["-c", WATCH], { stdio: ["pipe", "ignore", "ignore"], detached: true });
			this.#watch.on("error", () => {});
			this.#watch.stdin?.on("error", () => {});
			this.#watch.unref();
		}
		this.#watch.stdin?.write(`${what} ${group}\n`);
	}
}

function end({ pid }: ChildProcess, how: NodeJS.Signals): void {
	if (pid === undefined) return;
	try {
		process.kill(-pid, how);
	} catch {
		// It ended by itself.
	}
}
