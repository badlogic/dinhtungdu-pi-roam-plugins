// The texts people read.
import { worktreesPlugin } from "./plugin.ts";

const files = (n: number) => (n === 1 ? "1 file" : `${n} files`);
const commits = (n: number) => (n === 1 ? "1 commit" : `${n} commits`);

export const messages = worktreesPlugin.messages({
	en: {
		worktree: "Worktree",
		// The switch on the start screen.
		startOn: "New sessions here start in a copy of their own. Press to work in the project's folder.",
		startOff: "New sessions here work in the project's folder. Press to give each a copy of its own.",
		// The button in a session.
		move: "Work in a copy of the project",
		failed: "No worktree",
		moveTitle: "Work in a copy",
		moveText:
			"This session gets a copy of the project of its own, dependencies included, so it never edits the files another session is editing. What isn't committed in the project's folder stays there.",
		moveAct: "Move to a copy",
		problem: (why: string) => `This session was to start in a worktree, but it works in the project's folder: ${why}`,
		// The sheet.
		line: (branch: string, base: string) => `${branch}, from ${base}`,
		looking: "Looking…",
		clean: (base: string) => `Nothing here that ${base} doesn't have.`,
		uncommitted: (n: number) => `${files(n)} not committed.`,
		ahead: (n: number, base: string) => `${commits(n)} that ${base} doesn't have.`,
		behind: (n: number, base: string) => `${base} has ${commits(n)} this copy doesn't.`,
		commit: "Ask the agent to commit",
		push: (base: string) => `Push to ${base}`,
		merge: (base: string) => `Merge into ${base}`,
		landing: "Working on it…",
		update: (base: string) => `Bring in what's new on ${base}`,
		updated: "Up to date.",
		landed: (n: number, base: string) => `${commits(n)} on ${base}, pushed.`,
		landedHere: (n: number, base: string) => `${commits(n)} on ${base}, on this machine.`,
		landedApart: (n: number, base: string) =>
			`${commits(n)} on ${base}, pushed. The project's folder doesn't have them yet: something there is in the way. Pull there when it's free.`,
		conflict: (names: string) => `Nothing changed. Both sides changed the same lines in ${names}.`,
		resolve: "Ask the agent to sort it out",
		leave: "Delete this copy",
		leaveTitle: "Delete this copy?",
		leaveClean: "The session goes back to the project's folder.",
		leaveLoses: (what: string) => `This is lost: ${what} The session goes back to the project's folder.`,
		// What is sent to the agent.
		askCommit: "Commit your work on this branch.",
		askResolve: (base: string, names: string) =>
			`Rebase this branch onto the newest ${base} and resolve the conflicts in ${names}. Keep what both sides meant to do, then check that it still works.`,
		// Refusals.
		git: (words: string) => `Git: ${words}`,
		unreachable: "The machine this session works on can't be reached, or has no worktrees (Windows).",
		noRepository: "This session's folder is in no git repository with a commit.",
		noBranch: "The project's folder is on no branch. Check one out there first.",
		already: "This session's folder is a worktree already.",
		none: "This session has no worktree.",
		working: "The agent is still working. Wait until it is done, or stop it.",
		dirty: (n: number) => `${files(n)} not committed. Commit first.`,
		nothing: "There is nothing new to push.",
	},
});
