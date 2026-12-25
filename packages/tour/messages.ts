// The texts people read.
import { tourPlugin } from "./plugin.ts";

const files = (n: number) => (n === 1 ? "1 file" : `${n} files`);

export const messages = tourPlugin.messages({
	en: {
		title: "Tour",
		loading: "Looking at the change…",
		nowhere: "This session works in no folder.",
		noChange: "Nothing has changed in this session's folder.",
		// Before there is a tour.
		changed: (n: number) => `${files(n)} changed`,
		against: (n: number, base: string) => `${files(n)} changed since ${base}`,
		cut: "More changed than Pi lists here: this is only a part of it.",
		offer: "A tour takes you through this change in a few steps, in the order in which it is easiest to follow.",
		make: "Make the tour",
		asks: "This asks the session's model once, with the files and their changes.",
		making: "Making the tour…",
		makingText: "It takes a moment. You can leave: it will be here when you come back.",
		again: "Make it again",
		noTour: "There is no tour of this change yet.",
		// The overview.
		overview: "All steps",
		start: "Start",
		files,
		since: (n: number) =>
			n === 1 ? "1 file changed since this tour was made." : `${files(n)} changed since this tour was made.`,
		// A step.
		of: (number: number, count: number) => `Step ${number} of ${count}`,
		rest: "Everything else",
		restText: "What the tour doesn't explain.",
		back: "Back",
		next: "Next",
		done: "Done",
		changedSince: "Changed since",
		binary: "A binary file.",
		folder: (n: number) => `A new folder with ${files(n)}. Changes lists them.`,
		line: (n: number, within: string) => (within === "" ? `Line ${n}` : `Line ${n}, in ${within}`),
		noLines: "No lines changed.",
		patchCut: "Only the start of this file's change is here.",
		changes: "Open Changes",
		show: "Show what changed",
		// A comment.
		comment: "Comment",
		commentLabel: (title: string) => `What to tell the agent about “${title}”`,
		commentHint: "Goes to the agent as your message, with this step's files.",
		send: "Send",
		cancel: "Cancel",
		sent: "Sent to the agent.",
		// Why there is none.
		problemNoChange: "Nothing has changed in this session's folder.",
		problemNoModel: "This session has no model that can be asked. Choose one under the message box.",
		problemNoSteps: "The model's answer held no steps. Try again.",
		problemFailed: (why: string) => `No tour came of it: ${why}`,
	},
});
