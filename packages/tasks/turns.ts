// Which commands are heavy enough to take turns on a machine, and whether one may begin now. Nobody waits inside a
// command: who has no turn hears so at once and does something else. Values in, values out; `machine.ts` keeps the turns.
import type { Pace } from "./load.ts";

/** What runs a whole set of tests, where no file or test is named. */
const SET =
	/(^|\s|\/)((npm|pnpm|yarn|bun)\s+((run|--?\S+|\S+=\S+)\s+)*(test|t)(:\S+)?(\s|$)|playwright\s+test|vitest|jest|pytest|cargo\s+test|go\s+test\s+\S*\.\.\.|node\s(.*\s)?--test(\s|$)|test\/together\S*)/;
/** One file, or tests by their names, are light. */
const NAMED =
	/--test-name-pattern|--grep|(^|\s)-[gtk][\s=]|::|[\w./-]*(\.|_|\btest_)(test|spec|tests)\.\w+|test_\w+\.py/;
/** Programs that only read or write the words. */
const SAYS = /^\s*(echo|printf|grep|rg|sed|awk|cat|git|gh|ls|man|which|head|tail)\b/;
const HEREDOC = /<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\s*\2(?=\n|$)/g;

/** Whether `command` runs a whole set of tests. */
export const isHeavy = (command: string): boolean =>
	command
		.replaceAll(HEREDOC, "")
		.split(/&&|\|\||[;|\n()]/)
		.some((part) => !SAYS.test(part) && SET.test(part) && (!NAMED.test(part) || /\*\S*\.(test|spec)\./.test(part)));

/** The lock that sessions waited for in turn before, inside a command where nobody saw it. */
export const waitsForLock = (command: string): boolean => /\b(lockf|flock)\b[^\n]*pi-heavy\.lock/.test(command);
export const NO_LOCK =
	"nobody waits for /tmp/pi-heavy.lock any more. Run the command itself, without `lockf` or `flock`: if the machine has too much to do, you hear so at once.";

/** Refused for this long, a run begins all the same (ms). */
export const ANYHOW = 3 * 60_000;

/** Whether one more may begin beside `running` others; `waited`: since its session was first refused (ms). */
export function mayBegin({
	running,
	pace,
	cores,
	waited,
}: {
	readonly running: number;
	readonly pace: Pace;
	readonly cores: number;
	readonly waited: number;
}): boolean {
	if (waited >= ANYHOW) return true;
	return running < { calm: Math.max(1, Math.floor(cores / 4)), busy: 1, full: 0 }[pace];
}

/** What a session without a turn hears. */
export const notNow = (machine: string, running: number, waited: number): string => {
	const minutes = Math.max(1, Math.ceil((ANYHOW - waited) / 60_000));
	const at =
		running === 0
			? "has too much to do"
			: `runs ${running === 1 ? "a whole test set" : `${running} whole test sets`}`;
	return `${machine} ${at} now, so this one didn't begin. Don't wait for it: go on with something else, or run only the test \
files your change touches, by name, which needs no turn. In ${minutes} ${minutes === 1 ? "minute" : "minutes"} it may begin in any case, with less at once \
(\`--test-concurrency=1\`).`;
};
