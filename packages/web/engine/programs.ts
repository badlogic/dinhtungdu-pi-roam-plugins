// The lock on other programs. Node's permission model refuses them already; this says so the way a missing program does, so
// the engine takes the way it has without one: GitHub's public addresses in place of `gh`, which is signed in as the person.
import programs from "node:child_process";
import { syncBuiltinESMExports } from "node:module";

export function lockPrograms(): void {
	const missing = () => Object.assign(new Error("Other programs are off here"), { code: "ENOENT" });
	const refuse = () => {
		throw missing();
	};
	const execFile = (...args: unknown[]) => {
		const answer = args.at(-1);
		if (typeof answer !== "function") throw missing();
		queueMicrotask(() => answer(missing(), "", ""));
	};
	Object.assign(programs, { execFile, exec: execFile, spawn: refuse, fork: refuse });
	Object.assign(programs, { execSync: refuse, execFileSync: refuse, spawnSync: refuse });
	syncBuiltinESMExports();
}
