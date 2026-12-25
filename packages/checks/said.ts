// What Pi says to the agent for a goal: what is wanted, and what the checks said when they failed.
import type { Goal, Result } from "./contract.ts";

const listed = (commands: readonly string[]) => commands.map((command) => `- \`${command}\``).join("\n");

/** The goal, as its first message. */
export const aimed = (goal: Goal, commands: readonly string[]): string => `${goal.text}

---
This is a goal: work on it until it is true, without waiting for an answer in between. Whenever your turn ends, Pi itself \
runs the project's checks on the files as they are then:
${listed(commands)}
If one fails you get its output and go on, ${goal.rounds} ${goal.rounds === 1 ? "try" : "tries"} at most. So end your turn when you \
believe that what is wanted is true and the checks pass. Never change a check or its command to make it pass, unless \
that is the goal.`;

/** What failed, after a round. */
export const failedAgain = (goal: Goal, results: readonly Result[]): string => {
	const failed = results.filter(({ state }) => state === "failed");
	const parts = failed.map(({ command, exit, output }) => {
		// Longer than any fence in what it holds.
		const fence = "`".repeat(Math.max(3, ...[...output.matchAll(/`+/g)].map(([run]) => run.length + 1)));
		const how = exit === null ? "did not finish" : `ended with ${exit}`;
		return `\`${command}\` ${how}. The end of its output:\n${fence}\n${output}\n${fence}`;
	});
	return `Pi ran the checks on the files as they are now, and ${failed.length === 1 ? "one fails" : `${failed.length} fail`}. \
This is try ${goal.round} of ${goal.rounds}. The goal is still: ${goal.text}

${parts.join("\n\n")}

Find the cause and fix that, not the check. Then end your turn: Pi runs them again.`;
};

/** Every command passed, but on files that were changing. */
export const kept = (goal: Goal): string =>
	`Pi ran the checks and every command passed, but files changed while they ran, twice in a row, so the result is of no one \
state. This is try ${goal.round} of ${goal.rounds}. Find what changes them: something still running, or a command that writes \
files git doesn't ignore. Then end your turn: Pi runs them again.`;
