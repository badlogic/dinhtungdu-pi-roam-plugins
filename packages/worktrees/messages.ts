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
		// How finished work goes out, for the whole project.
		goes: "In this project",
		goesMain: (base: string) => `Push to ${base}`,
		goesPull: "Open a pull request",
		// The pull request.
		asking: "Asking GitHub…",
		pullNamed: (n: number, title: string) => `#${n}: ${title}`,
		pullMerged: "It is merged.",
		pullClosed: "It was closed without a merge.",
		unsent: (n: number, number: number) => `${commits(n)} not in #${number} yet.`,
		checksFailed: (n: number, names: string) => `${n === 1 ? "A check" : `${n} checks`} failed: ${names}.`,
		checksRunning: (n: number, all: number) =>
			all === 1 ? "Its check is still running." : `${n} of ${all} checks still running.`,
		checksPassed: (n: number) => (n === 1 ? "Its check passed." : `${n} checks passed.`),
		comments: (n: number, who: string) => `${n === 1 ? "A new comment" : `${n} new comments`} from ${who}.`,
		draft: "It is a draft. Mark it as ready on GitHub to merge it.",
		conflicts: (base: string) => `It changes the same lines as ${base}.`,
		changes: "A reviewer asked for changes.",
		review: "It waits for a review.",
		behindBase: (base: string) => `GitHub wants it to have what's new on ${base} first.`,
		blocked: "GitHub doesn't allow the merge yet. The request's page says why.",
		unknown: "GitHub is still working out if it can be merged.",
		open: "Open a pull request",
		more: (n: number) => `Push to #${n}`,
		sendChecks: "Ask the agent to fix the checks",
		sendComments: (n: number) => (n === 1 ? "Send the comment to the agent" : `Send ${n} comments to the agent`),
		mergePull: (n: number) => `Merge #${n}`,
		mergeAnyway: (n: number) => `Merge #${n} all the same`,
		mergedApart: (n: number, base: string) =>
			`#${n} is merged into ${base}. The project's folder doesn't have it yet: something there is in the way. Pull there when it's free.`,
		queued: (n: number) => `GitHub merges #${n} when its turn comes.`,
		leave: "Delete this copy",
		leaveTitle: "Delete this copy?",
		leaveClean: "The session goes back to the project's folder.",
		leaveLoses: (what: string) => `This is lost: ${what} The session goes back to the project's folder.`,
		// What is sent to the agent.
		askCommit: "Commit your work on this branch.",
		askResolve: (base: string, names: string) =>
			`Rebase this branch onto the newest ${base} and resolve the conflicts in ${names}. Keep what both sides meant to do, then check that it still works.`,
		askChecks: (n: number, checks: string) =>
			`These checks failed on pull request #${n}:\n\n${checks}\n\nFind out why (\`gh run view <run> --log-failed\` shows a GitHub Actions run), fix it and commit. I push it.`,
		askComments: (n: number, written: string) =>
			`New comments on pull request #${n}:\n\n${written}\n\nChange what they are right about and commit; I push it. Tell me where you see it differently, and why.`,
		// Refusals.
		ghMissing:
			"Pull requests need GitHub's program gh on this session's machine, and it isn't there. Install it from cli.github.com.",
		ghSignedOut: "gh isn't signed in to GitHub on this session's machine. Run gh auth login in a terminal there.",
		notGitHub: (host: string) =>
			`${host === "" ? "This repository has no remote named origin on GitHub" : `This repository is on ${host}, and gh knows no GitHub there`}. Pull requests work with GitHub only: choose to push instead.`,
		github: (words: string) => `GitHub: ${words}`,
		theirs:
			"Nothing pushed: someone else added commits to this branch on GitHub. Ask the agent to bring them in first.",
		moved: "Nothing merged: the pull request isn't as you saw it any more. Look again.",
		notMergeable: "GitHub doesn't allow this merge now.",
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
