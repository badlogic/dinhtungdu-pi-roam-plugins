// The texts people read.
import { queuePlugin } from "./plugin.ts";

export const messages = queuePlugin.messages({
	en: {
		// Send, held.
		queue: "Queue",
		holdToQueue: "Hold to queue: it waits until Pi is done.",
		// What waits, over the message field.
		waiting: "Waiting until Pi is done",
		waits: "Waits until Pi is done",
		changeIt: "Change it",
		cancel: "Cancel",
		close: "Close",
		discard: "Leave it",
		movePlace: (at: number, of: number) => `Move, ${at} of ${of}`,
		moreOf: "More",
		moveUp: "Move up",
		sendNow: "Send now",
		takeBack: "Take back",
		takenBack: "Taken back",
		keepWords: "Keep the words",
		takenAlready: "Pi has that one already.",
		tooLate: "Pi has that one already. This would be a new message.",
		waitsNoMore: "That one waits no more. This would be a new message.",
		fileComing: "Wait until the file is there.",
		stoppedFirst: "Pi stopped before it got here",
		sendOne: "Send",
		sendAll: (n: number) => (n === 2 ? "Send both" : `Send all ${n}`),
		attachesNothing: "The queue attaches no files",
	},
});
