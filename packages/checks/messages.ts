// The texts people read.
import { checksPlugin } from "./plugin.ts";

export const messages = checksPlugin.messages({
	en: {
		pill: "Run checks",
		checks: "Checks",
		// The mark, and the head of the pane.
		none: "No checks yet",
		unknown: "Not run yet",
		passed: "Passed",
		failed: "Failed",
		stale: "Out of date",
		running: "Running",
		waiting: "Waiting",
		mark: (standing: string) => `Checks: ${standing}`,
		markGoing: (round: number, of: number) => `Checks: Pi works until they pass, try ${round} of ${of}`,
		tryNow: (round: number) => `Try ${round}`,
		staleLine: "Something changed since they ran.",
		movedLine: "Files changed while they ran. If a command writes files of its own, let git ignore them.",
		// The commands.
		run: "Run",
		runAgain: "Run again",
		stop: "Stop",
		noOutput: "It printed nothing.",
		result: (command: string, state: string) => `${command}: ${state}`,
		noExit: "didn't finish",
		took: (ms: number) => {
			const seconds = Math.round(ms / 1000);
			// Nobody waited for it.
			if (seconds < 1) return "";
			return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
		},
		all: "Show all",
		less: "Show less",
		// Setting them.
		commands: "Commands that check the project",
		commandsHint: "One a line. Pi runs them itself, in every session of this folder.",
		commandsNone: "One a line, for every session of this folder. Leave it empty for no checks.",
		commandsMany: (most: number) => `${most} commands at most.`,
		commandsEmpty: "npm test",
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
		begin: "Give Pi a goal",
		beginHint: "It works by itself until the checks pass",
		goal: "What should be true when it's done?",
		goalFix: "The checks pass.",
		rounds: "Tries at most",
		fewer: "Fewer tries",
		more: "More tries",
		start: "Start",
		goingOn: "Working until the checks pass",
		round: (round: number, of: number) => `Try ${round} of ${of}`,
		reached: "Done",
		reachedLine: (round: number) => `The checks passed on try ${round}.`,
		over: "Stopped",
		overRounds: (n: number) => `The checks still failed after ${n === 1 ? "1 try" : `${n} tries`}.`,
		overSame: "The same failure kept coming back.",
		// In the conversation.
		saidGoal: "Goal",
		saidAgain: (round: number, of: number) => `The checks failed. Try ${round} of ${of}`,
		cardProposed: "Suggested checks",
		cardProposing: "Suggesting checks",
		cardRan: "Ran the checks",
		cardRunning: "Running the checks",
		// Refusals.
		noRepository: "Checks need a git repository, and this folder is in none.",
		unreachable: "The machine this session works on can't be reached, or can't run checks (Windows).",
		noCommands: "Set the commands first.",
		noFolder: "This session works in no folder.",
		busy: "The checks are running.",
		going: "Pi is working on a goal already.",
		words: (words: string) => words,
		git: (words: string) => `Git: ${words}`,
	},
});
