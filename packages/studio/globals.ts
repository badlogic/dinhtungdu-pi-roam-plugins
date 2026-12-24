// What is Pi's own and no app's: the requests its agents wait on, and its settings. Both are places of their own, one
// press from every page. Pi has its Settings outside any app; its Inbox it draws in Coding alone, whose sidebar is no
// part of it, so it is shown without (`places.module.css`).
import { PI_WORKSPACE, RequestInbox } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	homePath,
	InboxIcon,
	redirect,
	SettingsIcon,
	useAction,
	useHeld,
	useMe,
	useMessages,
	usePageView,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type ComponentType, useEffect, useLayoutEffect, useState } from "react";
import { messages } from "./messages.ts";

export type GlobalPlace = "inbox" | "settings";

/** The Inbox's piece of Coding's address, and its Settings face's. */
const INBOX = "~inbox";
const SETTINGS = "~settings";

/** Which of them the page shows. */
export function useGlobalPlace(): GlobalPlace | undefined {
	const page = usePageView();
	const route = useRoute();
	if (page.kind === "app" && page.app.id === CodingApp && page.piece[0] === INBOX) return "inbox";
	return route.kind === "target" && route.face.kind === "settings" ? "settings" : undefined;
}

export type Global = {
	readonly id: GlobalPlace;
	readonly title: string;
	/** Its title, and how many wait there. */
	readonly label: string;
	readonly waiting: number;
	readonly Icon: ComponentType;
	readonly path: string;
	readonly now: boolean;
};

const INFO = ["info"] as const;

/** Those the reader has: a person's Inbox, and Pi's Settings for whoever is present there. */
export function useGlobals(): readonly Global[] {
	const { t } = useMessages(messages);
	const now = useGlobalPlace();
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const info = pi.kind === "ready" ? pi.held.data.info : undefined;
	const person = useMe()?.kind === "person";
	const waiting = useWaiting(person);
	const inbox: Global = {
		id: "inbox",
		title: t("inbox"),
		label: waiting === 0 ? t("inbox") : t("inboxCount", waiting),
		waiting,
		Icon: InboxIcon,
		path: homePath([INBOX], CodingApp),
		now: now === "inbox",
	};
	return [
		...(person ? [inbox] : []),
		...(info?.present === true
			? [
					{
						id: "settings",
						title: t("settings"),
						label: t("settings"),
						waiting: 0,
						Icon: SettingsIcon,
						path: settingsPath(info.workspace),
						now: now === "settings",
					} as const,
				]
			: []),
	];
}

const settingsPath = (pi: string) => `/w/${pi}/settings`;

const REVISION = ["revision"] as const;

/** How many requests wait on the person. */
function useWaiting(person: boolean): number {
	const hold = useHeld(RequestInbox, person ? {} : undefined, REVISION);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const revision = held?.data.revision;
	const { overlap } = useAction(held);
	const [count, setCount] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `revision` says that there may be others now.
	useEffect(() => {
		if (held === undefined) return;
		let asked = true;
		void overlap((ctx) => held.plain.count({}, ctx)).then((reply) => {
			if (asked && reply.kind === "done") setCount(reply.value);
		});
		return () => {
			asked = false;
		};
	}, [held, revision, overlap]);
	return person ? count : 0;
}

/** Says on the page that it shows the Inbox alone, and takes Pi's Settings out of Coding, where Pi's own links go. */
export function GlobalsStandAlone() {
	const page = usePageView();
	const inbox = useGlobalPlace() === "inbox";
	useLayoutEffect(() => {
		document.documentElement.toggleAttribute("data-studio-alone", inbox);
		return () => document.documentElement.removeAttribute("data-studio-alone");
	}, [inbox]);
	const inCoding = page.kind === "app" && page.app.id === CodingApp && page.piece[0] === SETTINGS;
	// Pi's own alone: a project's or a session's are that place's, and stay with it.
	const pi =
		inCoding && page.path.length === 1 && page.target?.kind === "workspace" ? page.path[0]?.workspace : undefined;
	useEffect(() => {
		if (pi !== undefined) redirect(settingsPath(pi));
	}, [pi]);
	return null;
}
