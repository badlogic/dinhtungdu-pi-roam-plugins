// The texts people read.
import { checksPlugin } from "./plugin.ts";

export const messages = checksPlugin.messages({
	en: {
		checks: "Checks",
		// The mark, and the head of the pane.
		none: "No checks yet",
		unknown: "Not run yet",
		passed: "Passed",
		failed: "Failed",
		stale: "Out of date",
		running: "Running",
		mark: (standing: string) => `Checks: ${standing}`,
		passedLine: "For the files exactly as they are now.",
		failedLine: "For the files exactly as they are now.",
		staleLine: "Something changed since they ran.",
		movedLine:
			"Files changed while they ran, so they say nothing sure. If a command writes files of its own, let git ignore them.",
		unknownLine: "They haven't run in this session.",
		// The commands.
		run: "Run",
		runAgain: "Run again",
		stop: "Stop",
		noOutput: "It printed nothing.",
		exit: (code: number) => `exit ${code}`,
		noExit: "didn't finish",
		waiting: "waiting",
		took: (ms: number) => {
			const seconds = Math.round(ms / 1000);
			if (ms < 1000) return `${ms} ms`;
			return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
		},
		// Setting them.
		commands: "Commands",
		commandsHint: "One a line. They run in the project's folder, for every session that works in it.",
		commandsEmpty: "npm test",
		setUp: "Pi can run these by itself and show whether they pass, so you needn't take the agent's word for it.",
		edit: "Change the commands",
		use: "Use these",
		save: "Save",
		cancel: "Cancel",
		proposed: "Pi suggests these checks",
		proposedInstead: "Pi suggests these checks instead",
		dismiss: "No",
		settled: "Checks",
		settledNone: "No checks were set",
		// A goal.
		goal: "Goal",
		goalHint: "Say what should be true when it's done. Pi goes on by itself until the checks pass.",
		goalEmpty: "The cart shows the total with tax, and there is a test for it.",
		rounds: "Tries at most",
		fewer: "Fewer tries",
		more: "More tries",
		start: "Start",
		round: (round: number, of: number) => `Try ${round} of ${of}`,
		reached: "Done: the checks pass.",
		overRounds: (n: number) => `Stopped after ${n === 1 ? "1 try" : `${n} tries`}. The checks still fail.`,
		overSame: "Stopped: the same failure keeps coming back.",
		overStopped: "Stopped.",
		overFailed: (why: string) => `Stopped. ${why}`,
		another: "New goal",
		// In the conversation.
		saidGoal: "Goal",
		saidAgain: (round: number, of: number) => `The checks failed. Try ${round} of ${of}`,
		cardProposed: "Suggested checks",
		cardProposing: "Suggesting checks",
		cardRan: "Ran the checks",
		cardRunning: "Running the checks",
		// Refusals.
		noRepository: "Checks need a git repository: a result belongs to the exact files it was of.",
		unreachable: "The machine this session works on can't be reached, or can't run checks (Windows).",
		noCommands: "Set the commands first.",
		noFolder: "This session works in no folder.",
		busy: "The checks are running.",
		going: "A goal is going on already.",
		words: (words: string) => words,
		git: (words: string) => `Git: ${words}`,
	},
});
