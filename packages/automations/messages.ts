// The texts people read.
import { automationsPlugin } from "./plugin.ts";

const every = (minutes: number): string => {
	if (minutes % 1_440 === 0) return minutes === 1_440 ? "Every 24 hours" : `Every ${minutes / 1_440} days`;
	if (minutes % 60 === 0) return minutes === 60 ? "Every hour" : `Every ${minutes / 60} hours`;
	return `Every ${minutes} minutes`;
};

export const messages = automationsPlugin.messages({
	en: {
		app: "Automations",
		automation: "Automation",
		tickRead: "See when it runs",
		tickSteer: "Change, pause and run it",
		// The list.
		add: "New automation",
		loading: "Loading…",
		empty: "Nothing runs by itself yet",
		emptyWhy:
			"An automation is a prompt with a time: a report every morning, a check every hour. Make one here, or ask Pi for it in any session.",
		owners:
			"Only the owner of this Pi sees the automations of all its projects. Yours are in their project or session.",
		more: "Show more",
		once: (at: string) => `Once, ${at}`,
		daily: (time: string) => `Every day at ${time}`,
		weekly: (days: string, time: string) => `${days} at ${time}`,
		every,
		weekdays: "Weekdays",
		today: (time: string) => `today at ${time}`,
		tomorrow: (time: string) => `tomorrow at ${time}`,
		yesterday: (time: string) => `yesterday at ${time}`,
		onDay: (day: string, time: string) => `${day} at ${time}`,
		zone: (zone: string) => `${zone} time`,
		freshIn: (place: string) => `new session in ${place}`,
		sameIn: (place: string) => `in ${place}`,
		next: (at: string) => `Next ${at}`,
		soon: "Next in a moment",
		paused: "Paused",
		over: "Done, nothing more to come",
		working: "Running now",
		starting: "Starting",
		done: (at: string) => `Last run ${at}: done`,
		failed: (at: string) => `Last run ${at}: failed`,
		stopped: (at: string) => `Last run ${at}: stopped`,
		late: "late",
		never: "Not run yet",
		limited: (limit: number) => (limit === 1 ? "It had its one run for today" : `It had its ${limit} runs for today`),
		openSession: "Open its session",
		runNow: "Run now",
		pause: "Pause",
		resume: "Resume",
		edit: (name: string) => `Change ${name}`,
		remove: "Delete",
		removeOne: (name: string) => `Delete ${name}`,
		removeAsk: (name: string) => `Delete ${name}?`,
		removeWhy: "It won't run again. The sessions of its runs stay.",
		// The form.
		change: "Change automation",
		prompt: "What should Pi do?",
		promptHint: "Look through yesterday's errors and tell me what is new.",
		name: "Name",
		nameHint: "From its first words, if you leave it empty",
		when: "When",
		kindOnce: "Once",
		kindDaily: "Daily",
		kindWeekly: "Days",
		kindEvery: "Repeat",
		date: "Day",
		time: "Time",
		each: "Every",
		unit: "Unit",
		minutes: "minutes",
		hours: "hours",
		where: "Where",
		whereHint: "A session it runs in again keeps what was said there.",
		choose: "Choose",
		fresh: (place: string) => `New session in ${place}`,
		same: (name: string) => `Session: ${name}`,
		limit: "Runs a day at most",
		save: "Save",
		make: "Make it",
		tooMany: (runs: number, limit: number) => `That is ${runs} runs a day: it stops after ${limit}.`,
		firstRun: (at: string) => `Runs first ${at}`,
		needPrompt: "Say what Pi should do.",
		needWhere: "Choose where it runs.",
		needDays: "Choose a weekday.",
		needEvery: "Every 5 minutes is the shortest.",
		needTime: "Choose a day and a time.",
		needLimit: "From 1 to 288 runs a day.",
		// In a run's session.
		saidNow: "Run by hand",
		saidDue: (at: string) => `Due ${at}`,
		saidLate: (at: string) => `Late: it was due ${at}`,
		// Refusals.
		past: "That time has passed.",
		noDay: "There is no such day.",
		noZone: "There is no such time zone.",
		atWork: "It is running already.",
		limitReached: "It had all its runs for today. Allow more, or wait until tomorrow.",
		// Why a run failed.
		noModel: "New sessions there have no model. Set one in the project's settings.",
		noPlace: "Its project or session is archived or gone.",
		noSession: "Its session is archived or gone.",
		noAnswer: "Its session ended without an answer.",
		neverEnded: "It didn't end within a day.",
	},
});

/** A text of the plugin in English, for what is stored and for agents. */
export const inWords = (
	key:
		| "automation"
		| "past"
		| "noDay"
		| "noZone"
		| "atWork"
		| "limitReached"
		| "noModel"
		| "noPlace"
		| "noSession"
		| "noAnswer"
		| "neverEnded",
): string => messages.in(undefined).render(messages.message(key));
