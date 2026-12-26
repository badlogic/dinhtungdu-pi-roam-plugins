// The texts people read. What agents read is in `tools.ts` and `trouble.ts`.
import { webPlugin } from "./plugin.ts";

export const messages = webPlugin.messages({
	en: {
		kindTitle: "Web",
		tickRead: "See what agents may do on the web",
		tickUse: "Search the web and read pages",
		tickEdit: "Switch the web tools on and off",
		tickChoose: "Choose the search service and its key",
		hiddenLine: "Disabled here: agents here and below can't look anything up on the web.",
		note: "Agents search the web and read public pages. They never sign in anywhere, and reach nothing on this machine or its network.",
		toolSearch: "Search the web",
		toolOpen: "Open pages",
		toolCheck: "Check claims against sources",
		searchWith: "Search with",
		google: "Google, by Antigravity",
		googleGoes:
			"What agents search for goes to Google, with your Antigravity sign-in. When it doesn't answer, or others write in the session too, it goes to Exa.",
		free: (name: string) => `${name}, no key`,
		keyed: (name: string) => `${name}, your key`,
		goesTo: (name: string) => `What agents search for goes to ${name}. No other service is asked when it fails.`,
		keyFor: (name: string) => `Key for ${name}`,
		keyHint: "Paste it here",
		keyFrom: "Get a key",
		keyKept: "Kept in Pi's vault",
		saveKey: "Save and use",
		removeKey: "Remove the key",
		noKey: "This service needs a key first.",
		// The steps in a chat.
		searched: (query: string) => `Searched for ${query}`,
		searching: (query: string) => `Searching for ${query}`,
		searchedPlain: "Searched the web",
		searchingPlain: "Searching the web",
		opened: (host: string) => `Read ${host}`,
		opening: (host: string) => `Reading ${host}`,
		openedPlain: "Read a page",
		openingPlain: "Reading a page",
		readOn: "Read on in a page",
		readingOn: "Reading on in a page",
		checked: (claim: string) => `Checked ${claim}`,
		checking: (claim: string) => `Checking ${claim}`,
		checkedPlain: "Checked a claim",
		checkingPlain: "Checking a claim",
		searchedTimes: (count: number, place: "first" | "later") =>
			`${place === "first" ? "Searched" : "searched"} the web${count === 1 ? "" : ` ${count} times`}`,
		openedTimes: (count: number, place: "first" | "later") =>
			`${place === "first" ? "Read" : "read"} ${count === 1 ? "a web page" : `${count} web pages`}`,
		checkedTimes: (count: number, place: "first" | "later") =>
			`${place === "first" ? "Checked" : "checked"} ${count === 1 ? "a claim" : `${count} claims`}`,
		nothingFound: "Nothing found",
	},
});
