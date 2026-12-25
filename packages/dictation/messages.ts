// The texts people read.
import { dictationPlugin } from "./plugin.ts";

export const messages = dictationPlugin.messages({
	en: {
		dictate: "Dictate",
		discard: "Discard",
		use: "Add to the message",
		recording: "Listening",
		asking: "Allow the microphone",
		quiet: "The microphone is paused",
		left: (time: string) => `Said before, ${time}`,
		writing: "Writing it down…",
		again: "Try again",
		nothing: "Nothing was heard",
		blocked: "The microphone is blocked for this page",
		noMicrophone: "No microphone found",
		insecure: "The microphone needs an https address",
		setup: "Whisper isn't installed where Pi runs",
		gone: "The recording is gone",
		broken: "It couldn't be written down",
	},
});
