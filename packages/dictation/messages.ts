// The texts people read.
import { dictationPlugin } from "./plugin.ts";

export const messages = dictationPlugin.messages({
	en: {
		dictate: "Dictate",
		discard: "Discard",
		stop: "Stop, and look it over",
		send: "Send",
		recording: "Listening",
		asking: "Allow the microphone",
		// One line of the row, also on the smallest phone.
		quiet: "Paused, mic in use",
		unheard: "Can't hear you yet",
		left: "Recorded",
		add: "Add",
		discarded: "Discarded",
		undo: "Undo",
		close: "Close",
		writing: "Writing it down…",
		writingToSend: "Sending, stay here…",
		// What stands in the chat until the message does.
		sending: "Writing down…",
		here: "Not sent yet: keep this page open",
		// Why one that was sent came back.
		notHeard: "Not sent: nothing was heard",
		notSetup: (missing: string) => `Not sent: ${missing} isn't installed where Pi runs.`,
		notBroken: "Not sent: it couldn't be written down.",
		notCut: "Not sent: not all of it arrived.",
		notClosed: "Not sent: you can't write here any more.",
		notUnsent: "Not sent: Pi didn't take it.",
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
