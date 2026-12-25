// The texts people read.
import { tasksPlugin } from "./plugin.ts";

const pieces = (n: number) => (n === 1 ? "1 piece of work" : `${n} pieces of work`);

export const messages = tasksPlugin.messages({
	en: {
		work: "Project's work",
		tickRead: "See the project's work",
		tickRun: "Start and steer the project's work",
		tickEntrust: "Let the project's conversation manage its sessions",
		// The home.
		home: "Home",
		ask: "What do you want to do?",
		workOn: "Work on",
		conversation: "Open conversation",
		openConversation: (said: string) => `Open the conversation. ${said}`,
		thinking: "Working on it…",
		settings: "How work is done here",
		proposed: "Shall I start?",
		needs: "Waiting on you",
		review: "Ready to push",
		working: "Working",
		waiting: "Next",
		stopped: "Stopped",
		done: "Done",
		failed: "Failed",
		more: "Show more",
		startAll: (n: number) => (n === 1 ? "Start" : `Start all ${n}`),
		start: "Start",
		notNow: "Not now",
		stop: "Stop",
		stopAll: "Stop all",
		goOn: "Go on",
		push: "Push to main",
		answer: "Answer",
		answerPlaceholder: "Your answer",
		otherAnswer: "Other…",
		options: (title: string) => `More about ${title}`,
		waitsFor: (titles: string) => `After ${titles}`,
		soon: "Begins when there is room",
		starting: "Getting its copy of the project ready",
		reading: (what: string) => `Reading ${what}`,
		editing: (what: string) => `Editing ${what}`,
		running: (what: string) => `Running ${what}`,
		using: (what: string) => `Using ${what}`,
		script: "Running a script",
		// One piece.
		openSession: "Open its session",
		told: "What it was told",
		project: "Conversation:",
		markDone: "Mark as done",
		again: "Begin again",
		remove: "Take it away",
		landConflict: "Someone changed the same lines. Its session sorts it out.",
		// The settings.
		asks: "Ask before big work",
		asksHint: "More than two pieces at once, or something large. Off: everything starts right away.",
		lands: "Push finished work to main",
		landsHint: "Off: finished work waits here until you push it.",
		atOnce: "At once",
		atOnceHint: "How many work side by side.",
		rules: "What holds for all work here",
		rulesHint: "Every session reads this. Pi adds to it when you say so in the conversation.",
		save: "Save",
		archives: "Archive finished sessions",
		archivesHint: "Ten minutes after, once nothing is left in them. A word to one brings it back.",
		manages: "Trust the conversation",
		managesHint:
			"It archives, renames, reads, writes to and stops this project's sessions without asking. It never deletes or shares.",
		managesRests: (names: string) =>
			`Rests while someone who isn't Admin of this project can write in the conversation: ${names}.`,
		managesNotYours: "An Admin of this project decides this.",
		// In a conversation.
		didArchive: (n: number, name: string) => (n === 1 ? `Archived “${name}”` : `Archived ${n} sessions`),
		didFinish: (n: number, name: string) =>
			n === 1 ? `Archived “${name}”, finished` : `Archived ${n} finished sessions`,
		didRestore: (n: number, name: string) =>
			n === 1 ? `Took “${name}” out of the Archive` : `Took ${n} sessions out of the Archive`,
		didRename: (was: string, name: string) => `Renamed “${was}” to “${name}”`,
		didStop: (name: string) => `Stopped “${name}”`,
		didTell: (name: string) => `Wrote to “${name}”`,
		undo: "Undo",
		waitingOnYou: (n: number) => (n === 1 ? "1 waiting on you" : `${n} waiting on you`),
		newsDone: (title: string) => `${title}: done`,
		newsNeeds: (title: string) => `${title}: has a question`,
		long: (seconds: number) => {
			const minutes = Math.floor(seconds / 60);
			if (seconds < 60) return `${Math.max(1, seconds)}s`;
			return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
		},
		took: (long: string) => `took ${long}`,
		cardStarted: (n: number) => `Split off ${pieces(n)}`,
		cardStarting: (n: number) => `Splitting off ${pieces(n)}`,
		// Refusals.
		rule: (words: string) => words,
		noModel: "New sessions here have no model. Set one in the project's settings.",
		noSession: "It has no session yet.",
	},
});
