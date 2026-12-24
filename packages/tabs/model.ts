// What a tab is and the rules over the list, as plain data and functions. The list is one preference of the person, so
// every device shows the same tabs. Chats and Library always stay: everything else is reachable from them.
import {
	arr,
	attention,
	bool,
	lit,
	obj,
	oneOf,
	type Static,
	ThingId,
	union,
	ViewId,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { tabsPlugin } from "./plugin.ts";

/** How many tabs there are at most: what a phone's bar holds. */
export const MAX = 5;

export const BuiltIn = oneOf("chats", "inbox", "projects", "library");
export type BuiltIn = Static<typeof BuiltIn>;

export const Tab = union([
	obj({ kind: lit("builtIn"), name: BuiltIn }),
	obj({ kind: lit("app"), app: ViewId }),
	obj({ kind: lit("place"), workspace: WorkspaceId }),
	obj({ kind: lit("thing"), workspace: WorkspaceId, thing: ThingId }),
]);
export type Tab = Static<typeof Tab>;

const builtIn = (name: BuiltIn): Tab => ({ kind: "builtIn", name });
export const CHATS = builtIn("chats");
export const INBOX = builtIn("inbox");
export const PROJECTS = builtIn("projects");
export const LIBRARY = builtIn("library");

export const START: readonly Tab[] = [CHATS, INBOX, PROJECTS, LIBRARY];

/** The person's tabs, in order, and whether their names show. */
export const TabsPreference = tabsPlugin.preference<{ tabs: Tab[]; names: boolean }>("tabs", {
	version: 1,
	schema: obj({ tabs: arr(Tab, { max: MAX }), names: bool() }),
	default: { tabs: [...START], names: false },
});

/** A tab's key: the same for the same target. */
export function keyOf(tab: Tab): string {
	switch (tab.kind) {
		case "builtIn":
			return tab.name;
		case "app":
			return `app:${tab.app}`;
		case "place":
			return `place:${tab.workspace}`;
		case "thing":
			return `thing:${tab.thing}`;
	}
}

export const isFixed = (tab: Tab): boolean =>
	tab.kind === "builtIn" && (tab.name === "chats" || tab.name === "library");

export const has = (tabs: readonly Tab[], tab: Tab): boolean => tabs.some((each) => keyOf(each) === keyOf(tab));

/** The list as it may be: no tab twice, the fixed ones in it, `MAX` at most. */
export function clean(tabs: readonly Tab[]): Tab[] {
	const kept: Tab[] = [];
	for (const tab of tabs) if (!has(kept, tab)) kept.push(tab);
	const missing = [CHATS, LIBRARY].filter((tab) => !has(kept, tab));
	while (kept.length + missing.length > MAX) {
		const at = kept.findLastIndex((tab) => !isFixed(tab));
		kept.splice(at === -1 ? kept.length - 1 : at, 1);
	}
	return [...kept, ...missing];
}

/** `tab` added at `at` (left out: before Library where that is last); unchanged when full. */
export function added(tabs: readonly Tab[], tab: Tab, at?: number): Tab[] {
	if (has(tabs, tab) || tabs.length >= MAX) return [...tabs];
	const last = tabs.at(-1);
	const end = last !== undefined && keyOf(last) === "library" ? tabs.length - 1 : tabs.length;
	return tabs.toSpliced(at ?? end, 0, tab);
}

export const removed = (tabs: readonly Tab[], tab: Tab): Tab[] =>
	tabs.filter((each) => isFixed(each) || keyOf(each) !== keyOf(tab));

/** `tab` in the place of `old`; unchanged for a fixed one. */
export const replaced = (tabs: readonly Tab[], old: Tab, tab: Tab): Tab[] =>
	isFixed(old) || has(tabs, tab) ? [...tabs] : tabs.map((each) => (keyOf(each) === keyOf(old) ? tab : each));

export function moved(tabs: readonly Tab[], tab: Tab, to: number): Tab[] {
	const rest = tabs.filter((each) => keyOf(each) !== keyOf(tab));
	return rest.length === tabs.length ? [...tabs] : rest.toSpliced(Math.max(0, Math.min(to, rest.length)), 0, tab);
}

/** Two letters for a place's tab, so two projects are told apart: "pi-roam-plugins" is "Pi". */
export function letters(name: string): string {
	const [first = "?", second = ""] = [...name.trim()];
	return first.toUpperCase() + second.toLowerCase();
}

/** Where the page is, as far as the tabs ask. */
export type Where = {
	readonly app: string | undefined;
	readonly piece: string | undefined;
	/** The places from Pi down to what shows. */
	readonly path: readonly string[];
	/** The place or the thing that shows itself (not something below it). */
	readonly place: string | undefined;
	readonly thing: string | undefined;
};

export const PROJECTS_PIECE = "~projects";
const INBOX_PIECE = "~inbox";

/** How well `tab` names `where`: 0 not at all, more for the nearer. */
function match(tab: Tab, where: Where, apps: { readonly coding: string; readonly library: string }): number {
	const inbox = where.app === apps.coding && where.piece === INBOX_PIECE;
	switch (tab.kind) {
		case "thing":
			return where.thing === tab.thing ? 1000 : 0;
		case "place":
			return inbox || where.app === apps.library ? 0 : 10 * (where.path.indexOf(tab.workspace) + 1);
		case "app":
			return where.app === tab.app ? 5 : 0;
		case "builtIn":
			if (tab.name === "inbox") return inbox ? 1000 : 0;
			if (tab.name === "library") return where.app === apps.library ? 2 : 0;
			if (tab.name === "projects") return where.app === apps.library && where.piece === PROJECTS_PIECE ? 3 : 0;
			return where.app === apps.coding && !inbox ? 1 : 0;
	}
}

/**
 * The tab the page belongs to. What was opened from a tab stays in it (a session opened from Chats stays in Chats,
 * also where its project is a tab; a board opened from Library stays in Library), unless the page is a tab itself.
 */
export function activeTab(
	tabs: readonly Tab[],
	where: Where,
	before: string | undefined,
	apps: { readonly coding: string; readonly library: string },
): Tab | undefined {
	const best = tabs
		.map((tab) => ({ tab, score: match(tab, where, apps) }))
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score)[0];
	const itself = tabs.find(
		(tab) =>
			(tab.kind === "thing" && tab.thing === where.thing) || (tab.kind === "place" && tab.workspace === where.place),
	);
	if (itself !== undefined && where.app === apps.coding && where.piece !== INBOX_PIECE) return itself;
	const last = tabs.find((tab) => keyOf(tab) === before);
	if (last?.kind === "builtIn" && where.app === apps.coding && where.piece !== INBOX_PIECE) {
		if (last.name === "chats") return last;
		if ((last.name === "library" || last.name === "projects") && (where.path.length > 1 || where.thing !== undefined))
			return last;
	}
	return best?.tab;
}

/** The sessions that work or wait for someone, for the status in the title bar. */
export const BusySessions = tabsPlugin.selection("busy-sessions", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: attention("working", "needs-you"),
	sort: [{ by: "touchedAt", dir: "desc" }],
});

export const AllProjects = tabsPlugin.selection("projects", {
	kinds: [Project],
	depth: "below",
	sort: [{ by: "touchedAt", dir: "desc" }],
});

/** Every board, document and widget. A Selection of things answers the Pi's owners only. */
export const AllSpaces = tabsPlugin.selection("spaces", {
	kinds: [BoardKind, DocumentKind, WidgetKind],
	depth: "everything",
	sort: [{ by: "touchedAt", dir: "desc" }],
});
