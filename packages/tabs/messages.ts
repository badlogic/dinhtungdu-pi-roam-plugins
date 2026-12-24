// The texts people read.
import { tabsPlugin } from "./plugin.ts";

export const messages = tabsPlugin.messages({
	en: {
		tabs: "Tabs",
		home: "Home",
		chats: "Chats",
		inbox: "Inbox",
		projects: "Projects",
		library: "Library",
		inboxWaiting: (count: number) => `Inbox, ${count} waiting`,
		customize: "Customize tabs",
		yourTabs: "Your tabs",
		done: "Done",
		free: (count: number) => `${count} free. Add one below, or drag to reorder.`,
		full: "Drag to reorder, or pick one to swap in.",
		choose: (name: string) => `Choose the tab ${name} replaces.`,
		stays: "Always in your tabs",
		remove: (name: string) => `Remove ${name}`,
		replace: (name: string) => `Replace ${name}`,
		fixed: (name: string) => `${name}, always in your tabs`,
		gone: "Not available",
		thisPage: "This page",
		apps: "Apps",
		spaces: "Spaces",
		builtIn: "Built in",
		names: "Show names",
		reset: "Reset",
		addToTabs: "Add to tabs",
		inTabs: "In your tabs",
		more: "More",
		noProjects: "No projects yet. Make one from New in the sidebar.",
		noSpaces: "No boards, documents or widgets yet.",
		status: (working: number, waiting: number) =>
			[working > 0 ? `${working} working` : "", waiting > 0 ? `${waiting} waiting for you` : ""]
				.filter((part) => part !== "")
				.join(", "),
		agents: "Your agents",
		waits: "Waiting for you",
	},
});
