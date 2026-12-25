// The texts people read, in Pi and on a lock screen.
import { notifyPlugin } from "./plugin.ts";

export const messages = notifyPlugin.messages({
	en: {
		// On the lock screen.
		severalNeed: (n: number) => `${n} need you`,
		severalDone: (n: number) => `${n} finished`,
		someNeeds: "Something needs you",
		someDone: "Something is done",
		stopped: "It stopped and can't go on by itself.",
		asks: "It has a question for you.",
		answered: "It is done.",
		works: "This is how Pi tells you",
		worksLine: "A press opens the place.",
		// The settings.
		notifications: "Notifications",
		device: "On this device",
		deviceHint: "Hear when something needs you, with Pi closed too.",
		deviceDenied: "This browser blocks them for Pi. Allow them in its settings for this page.",
		deviceNone: "This browser can't show them.",
		deviceAdd: "Add Pi to your Home Screen first.",
		done: "Also when it's done",
		doneHint: "An answer you wait for, or a finished piece of work.",
		words: "Show what it says",
		wordsHint: "Off: the lock screen says only “Something needs you”.",
		quiet: "Quiet hours",
		quietHint: "What comes then is told when they end.",
		from: "From",
		to: "To",
		notAllowed: "The browser wasn't allowed to.",
		notYet: "Pi is still getting ready. Try again in a moment.",
		failed: "The browser couldn't be subscribed. Try again.",
		// The offer.
		offer: "Hear when Pi needs you?",
		turnOn: "Turn on",
		notNow: "Not now",
		on: "On",
		// The iPhone's way.
		addTitle: "Pi on your Home Screen",
		addWhy: "An iPhone notifies only from there.",
		addFirst: "Add Pi",
		addFirstHow: "Copy the link below. Then press Share (under ⋯ in a newer Safari) and “Add to Home Screen”.",
		addSecond: "Open it and paste the link",
		addSecondHow: "It signs you in there, once, within 10 minutes.",
		copyLink: "Copy sign-in link",
		copied: "Copied",
		copyFailed: "It couldn't be copied. Make a link under Settings, Sign in another device.",
		welcomeTitle: "Pi is on your Home Screen",
		welcome: "Hear when something needs you.",
		pasteHere: "Paste your sign-in link",
		signIn: "Sign in",
		pasteWrong: "That is no sign-in link of this Pi.",
		// Muting.
		mute: "Mute notifications",
		unmute: "Unmute notifications",
	},
});
