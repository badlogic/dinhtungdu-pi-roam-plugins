// The texts people read.
import { claudePlugin } from "./plugin.ts";
import { SIGN_IN } from "./trouble.ts";

export const messages = claudePlugin.messages({
	en: {
		title: "Claude Agent SDK",
		missing: "Claude Code isn't installed on this machine",
		missingHow: "Install it from claude.com/claude-code, then sign in with this command.",
		signedOut: "Claude Code isn't signed in",
		signedOutHow: "Run this in a terminal on the machine Pi runs on.",
		plan: (name: string) => `Signed in with your Claude ${name} plan`,
		planUnnamed: "Signed in with your Claude plan",
		byUse: "Signed in, billed by use",
		command: SIGN_IN,
		first: "First sign in to Claude Code",
		copy: "Copy the command",
		copied: "Copied",
		what: "Only your own sessions can use it.",
		planCost: "A plan isn't billed for the costs Pi shows: they count towards its limits.",
		ownersOnly: "Only an owner of this Pi can add this: it uses the sign-in of whoever runs Pi.",
		othersHere:
			"Someone else can write in this session. Claude through the Agent SDK answers only in an owner's own sessions. Choose another model.",
		signInThere: `Claude Code signs in by itself: run “${SIGN_IN}” in a terminal on the machine Pi runs on.`,
		noList: "Pi fetches no lists of models here.",
		listFailed: "The list of models couldn't be fetched. The last one stays.",
	},
});
