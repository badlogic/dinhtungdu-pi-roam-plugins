// What the tabs keep on the page: the list as last changed here (shown before the server answers), whether the person is
// customizing, and where each tab was left. The list itself is the person's preference (`model.ts`).
import { map, str } from "@earendil-works/pi-roam/v1";
import { plugin, useAction, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useCallback, useMemo, useRef } from "react";
import { clean, type Tab, TabsPreference } from "./model.ts";

const web = plugin("tung.tabs");

type Value = { readonly tabs: readonly Tab[]; readonly names: boolean };

const Draft = web.pageSlot<Value | undefined>("draft", { initial: undefined });

/** Customizing: `pending` is the tab to swap in, waiting for the one it replaces. */
export type Editing = { readonly open: boolean; readonly pending: Tab | undefined };
export const CLOSED: Editing = { open: false, pending: undefined };
export const EditingSlot = web.pageSlot<Editing>("editing", { initial: CLOSED });

let taker: ((tab: Tab) => void) | undefined;

/** Asks the dock for a tab from outside it (a sidebar row's menu, the Library): added, or swapped in when full. */
export function askFor(tab: Tab): void {
	taker?.(tab);
}

/** The dock takes what is asked for while it is mounted. */
export function takeAsks(take: (tab: Tab) => void): () => void {
	taker = take;
	return () => {
		if (taker === take) taker = undefined;
	};
}

/** Each tab's last address on this device, by its key: a press on the tab goes back there, also after a reload. */
export const LastSlot = web.pageSlot<Readonly<Record<string, string>>>("last", {
	initial: {},
	stored: { version: 1, schema: map(str()) },
});

/** The person's tabs, and the calls that change them (shown at once, taken back when refused). */
export function useTabs() {
	const [stored, store] = usePreference(TabsPreference);
	const [draft, setDraft] = usePageSlot(Draft);
	const { overlap, error } = useAction();
	const latest = useRef(0);
	const value: Value = draft ?? stored;
	const tabs = useMemo(() => clean(value.tabs), [value.tabs]);
	const names = value.names;
	const write = useCallback(
		(next: Value) => {
			const mine = ++latest.current;
			setDraft(next);
			void overlap((ctx) => store({ tabs: [...next.tabs], names: next.names }, ctx)).finally(() => {
				if (latest.current === mine) setDraft(undefined);
			});
		},
		[overlap, setDraft, store],
	);
	const setTabs = useCallback((next: readonly Tab[]) => write({ tabs: clean(next), names }), [write, names]);
	const setNames = useCallback((next: boolean) => write({ tabs, names: next }), [write, tabs]);
	return useMemo(() => ({ tabs, names, setTabs, setNames, error }), [tabs, names, setTabs, setNames, error]);
}
