// Where each app was left, so going back to it goes back there: the switcher's links, on this device.
import { map, PI_WORKSPACE, str } from "@earendil-works/pi-roam/v1";
import { homePath, plugin, redirect, usePageSlot, usePageView, useSelection } from "@earendil-works/pi-roam/v1/web";
import { useDrawnPage, useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect } from "react";
import { StudioHome, studioPlugin } from "./plugin.ts";
import { RecentSessions } from "./sessions.ts";

const web = plugin("tung.studio");

const LeftAt = web.pageSlot<Readonly<Record<string, string>>>("left-at", {
	initial: {},
	stored: { version: 2, schema: map(str()) },
});

/** The app the page shows, the one before it, and each app's last address. */
export function useApps(): {
	readonly now: string | undefined;
	readonly before: string | undefined;
	readonly at: (app: string) => string;
} {
	const next = usePageView();
	const page = useDrawnPage(next);
	const [left, setLeft] = usePageSlot(LeftAt);
	// The Inbox is drawn in Coding and no part of it: Coding is still where it was left.
	const inbox = page.kind === "app" && page.piece[0] === "~inbox";
	const now = page.kind === "app" && !inbox ? page.app.id : undefined;
	// An address by a target's ids alone is still on its way to its full one.
	const arrived = useRoute().kind !== "at" && page === next && now !== undefined;
	const address = addressOf(window.location);
	useEffect(() => {
		if (!arrived || now === undefined) return;
		setLeft((kept) => {
			const before = kept[NOW] === now ? kept[BEFORE] : kept[NOW];
			if (kept[now] === address && kept[NOW] === now) return kept;
			return { ...kept, [now]: address, [NOW]: now, ...(before === undefined ? {} : { [BEFORE]: before }) };
		});
	}, [arrived, now, address, setLeft]);
	return {
		now,
		before: left[NOW] === now ? left[BEFORE] : left[NOW],
		at: (app) => left[app] ?? homePath([], app as Parameters<typeof homePath>[1]),
	};
}

/** Beside the apps' ids, which hold a dot. */
const NOW = "now";
const BEFORE = "before";

/** There is one Home: Pi's own shows until there is a session to come back to (it sets a new Pi up), then ours. */
export function HomeStandIn() {
	const page = usePageView();
	const found = useSelection(RecentSessions, FIRST);
	const atPis = page.kind === "app" && page.app.id === PI_HOME && page.target === undefined;
	const some = found.kind === "ready" && found.rows.length > 0;
	useEffect(() => {
		if (atPis && some) redirect(homePath([], StudioHome));
	}, [atPis, some]);
	return null;
}

const PI_HOME = "pi.home.app";
const FIRST = { workspace: PI_WORKSPACE, screen: studioPlugin.id("home") };

/** The page's address without what lies over it (an open sheet's route). */
function addressOf({ pathname, search }: Location): string {
	const asked = new URLSearchParams(search);
	asked.delete("modal");
	const rest = asked.toString();
	return rest === "" ? pathname : `${pathname}?${rest}`;
}
