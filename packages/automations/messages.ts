// The texts people read.
import { automationsPlugin } from "./plugin.ts";

const every = (minutes: number): string => {
	if (minutes % 1_440 === 0) return minutes === 1_440 ? "Every 24 hours" : `Every ${minutes / 1_440} days`;
	if (minutes % 60 === 0) return minutes === 60 ? "Every hour" : `Every ${minutes / 60} hours`;
	return `Every ${minutes} minutes`;
};

export const messages = automationsPlugin.messages({
	en: {
		pillLater: "Check in an hour",
		pillLaterDone: (time: string) => `Checks at ${time}`,
		pillPrompt:
			"An hour ago something was still under way or waited for here. Look how it stands now and say it in a sentence or two, with what is next if there is anything.",
		app: "Automations",
		automation: "Automation",
		tickRead: "See when it runs",
		tickSteer: "Change, pause and run it",
		// The list.
		add: "New automation",
		new: "New",
		loading: "Loading…",
		empty: "Nothing runs by itself yet",
		emptyWhy: "A report every morning, a check every hour: say what, and when.",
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
		over: "No more runs",
		working: "Running now",
		starting: "Starting",
		done: (ago: string, late: boolean) => `done${late ? " late" : ""} ${ago}`,
		failed: (ago: string) => `failed ${ago}`,
		stopped: (ago: string) => `stopped ${ago}`,
		justNow: "just now",
		lastRun: (how: "done" | "failed" | "stopped", at: string, late: boolean) =>
			`Last run ${late ? "late, " : ""}${at}: ${how}`,
		limited: (limit: number) => (limit === 1 ? "Had its one run today" : `Had its ${limit} runs today`),
		openSession: "Open session",
		runNow: "Run now",
		pause: "Pause",
		resume: "Resume",
		edit: "Change",
		options: (name: string) => `Options of ${name}`,
		remove: "Delete",
		removeAsk: (name: string) => `Delete ${name}?`,
		removeWhy: "It won't run again. The sessions of its runs stay.",
		// The form.
		change: "Change automation",
		prompt: "What should Pi do?",
		promptHint: "What should Pi do? Like: look through yesterday's errors and tell me what is new.",
		name: "Name",
		when: "When",
		kindOnce: "Once",
		kindDaily: "Daily",
		kindWeekly: "Weekly",
		kindEvery: "Hourly",
		date: "Day",
		time: "Time",
		each: "Every",
		unit: "Unit",
		minutes: (count: number) => (count === 1 ? "minute" : "minutes"),
		hours: (count: number) => (count === 1 ? "hour" : "hours"),
		where: "Where",
		whereKeeps: "Keeps what was said",
		choose: "Choose",
		fresh: (place: string) => `New session in ${place}`,
		same: (name: string) => `In ${name}`,
		limit: "Runs a day at most",
		quiet: "Quiet",
		quietWhy: "It says something only when there is something new",
		isQuiet: "quiet",
		save: "Save",
		make: "Make",
		tooMany: (runs: number, limit: number) => `It would run ${runs} times, and stops after ${limit}`,
		planned: (when: string, first: string) => `${when}, first ${first}`,
		firstToday: "today",
		firstTomorrow: "tomorrow",
		firstOn: (day: string) => `on ${day}`,
		needPrompt: "Say what Pi should do.",
		needWhere: "It runs in a project or a session, and there is none yet. Make one in Coding first.",
		needDays: "Choose a weekday.",
		needEvery: "Every 5 minutes is the shortest.",
		needTime: "Choose a day and a time.",
		needLimit: "From 1 to 288 runs a day.",
		// In a run's session.
		saidNow: "Run by hand",
		saidLate: (at: string) => `Late: it was due ${at}`,
		saidWaits: "waiting",
		late: "late",
		nothingNew: "Nothing new",
		nothings: (at: string) => `Nothing new ${at}`,
		runFailed: "failed",
		runFailedWhy: (why: string) => (why === "" ? "Failed" : `Failed: ${why}`),
		earlier: "Show earlier messages",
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
