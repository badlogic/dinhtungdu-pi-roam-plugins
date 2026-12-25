// The texts people read.
import { dictationPlugin } from "./plugin.ts";

export const messages = dictationPlugin.messages({
	en: {
		dictate: "Dictate",
		discard: "Discard",
		use: "Add to the message",
		recording: "Listening",
		asking: "Allow the microphone",
		quiet: "Paused: the microphone is in use",
		unheard: "Can't hear you yet",
		left: "Recorded",
		add: "Add",
		discarded: "Discarded",
		undo: "Undo",
		close: "Close",
		writing: "Writing it down…",
		again: "Try again",
		nothing: "Nothing was heard",
		blocked: "Blocked. Allow the microphone in the browser.",
		noMicrophone: "No microphone found",
		insecure: "The microphone needs an https address",
		setup: (missing: string) => `${missing} isn't installed where Pi runs.`,
		gone: "The recording is gone",
		broken: "It couldn't be written down.",
		kept: "What you said is kept.",
	},
});
