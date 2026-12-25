// The texts people read.
import { tourPlugin } from "./plugin.ts";

const files = (n: number) => (n === 1 ? "1 file" : `${n} files`);

export const messages = tourPlugin.messages({
	en: {
		pill: "Take a tour",
		title: "Tour",
		loading: "Looking at the change…",
		nowhere: "This session works in no folder.",
		noChange: "Nothing has changed in this session's folder.",
		// Before there is a tour.
		changed: (n: number) => `${files(n)} changed`,
		against: (n: number, base: string) => `${files(n)} changed since ${base}`,
		cut: "More changed than Pi lists here: this is only a part of it.",
		offer: "See this change in a few steps, in the order that is easiest to follow.",
		make: "Make the tour",
		asks: "Asks this session's model once.",
		making: "Making the tour…",
		makingText: "You can leave: it will be here when you come back.",
		again: "Make it again",
		noTour: "There is no tour of this change yet.",
		// The overview.
		overview: "All steps",
		start: "Start",
		goOn: (n: number) => `Go on with step ${n}`,
		startAgain: "Start again",
		seen: "Looked at",
		files,
		since: (n: number) => `${files(n)} changed since this tour.`,
		// A step.
		of: (number: number, count: number) => `${number} of ${count}`,
		rest: "Everything else",
		restText: "What the tour doesn't explain.",
		back: "Back",
		next: "Next",
		done: "Done",
		changedSince: "Changed since",
		binary: "Not text",
		added: "New",
		deleted: "Deleted",
		renamed: "Renamed",
		copied: "Copied",
		line: (n: number, within: string) => (within === "" ? `Line ${n}` : `Line ${n}, in ${within}`),
		noLines: "No lines changed.",
		patchCut: "Only the start of this file's change is here.",
		changes: "Open Changes",
		// A comment.
		comment: "Comment",
		commentLabel: (title: string) => `What to tell the agent about “${title}”`,
		commentHint: "Tell the agent about this step",
		send: "Send",
		cancel: "Close",
		sent: "Sent",
		// Why there is none.
		problemNoChange: "Nothing has changed in this session's folder.",
		problemNoModel: "This session has no model that can be asked. Choose one under the message box.",
		problemNoSteps: "The model's answer held no steps. Try again.",
		problemFailed: (why: string) => `No tour came of it. Try again. ${why}`,
	},
});
