// The title bar's end, the same on every page: who needs the person, the apps by name, what is no app's (`globals.ts`)
// and the account. Pi's own bar draws the rest. A phone has all of it at its foot (`dock.tsx`).
import { useCommand, useLinkHref, useLinks, useMessages, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { type TitleBarViewProps, useSharedPhoneBar } from "@earendil-works/pi-roam/v1/web/chrome";
import { type RefObject, useLayoutEffect, useRef } from "react";
import { moodOf, useAwake } from "./awake.ts";
import styles from "./bar.module.css";
import { GoHome, NextWaiting } from "./commands.ts";
import { CreatureTile } from "./creature.tsx";
import { Dock } from "./dock.tsx";
import { BeforePage, usePageKey } from "./flight.tsx";
import { useGlobals } from "./globals.ts";
import { messages } from "./messages.ts";
import { useApps } from "./places.ts";
import { StudioHome } from "./plugin.ts";
import { useShownSession } from "./shown.ts";
import { useSwitch } from "./switch.ts";
import { SessionTitle } from "./title.tsx";
import { IN_CODING, useCodings } from "./whereabouts.ts";

export function StudioBar(model: TitleBarViewProps) {
	const { BuiltIn, account } = model;
	const narrow = useNarrowViewport();
	const page = usePageKey();
	// A phone bar shared with the host has the host's own switcher and menu.
	if (useSharedPhoneBar()) return <BuiltIn {...model} />;
	// A phone's stands at the thumb (`dock.tsx`); its bar keeps the list and the name.
	if (narrow)
		return (
			<>
				<BuiltIn {...model} account={<BeforePage page={page} />} home={null} />
				<Dock />
			</>
		);
	return (
		<BuiltIn
			{...model}
			account={
				<>
					<BeforePage page={page} />
					<NeedsYou />
					<AppTabs />
					{account}
				</>
			}
			// Home is the first of the apps; at the bar's start stands what is worked on.
			home={<SessionTitle />}
		/>
	);
}

/** More than these by name would crowd the tabs beside them: then only the one in use says its name. */
const NAMED = 4;

function AppTabs() {
	const { t } = useMessages(messages);
	const { apps, toggle } = useSwitch();
	const globals = useGlobals();
	const href = useLinkHref();
	const list = useRef<HTMLElement>(null);
	const card = useRef<HTMLSpanElement>(null);
	const now = apps.find((app) => app.now)?.id ?? globals.find((each) => each.now)?.id;
	useLifted(list, card, `${now} ${apps.length} ${globals.length}`);
	useCommand(GoHome, toggle);
	return (
		<nav
			aria-label={t("apps")}
			className={styles.apps}
			data-crowded={apps.length > NAMED ? "" : undefined}
			data-studio-apps=""
			ref={list}
		>
			<span aria-hidden="true" className={styles.lifted} ref={card} />
			{apps.map(({ id, title, Icon, href, now }) => (
				<a
					aria-current={now ? "page" : undefined}
					className={styles.app}
					data-studio-app={id}
					href={href}
					key={id}
					title={apps.length > NAMED ? title : undefined}
				>
					<Icon />
					<span>{title}</span>
				</a>
			))}
			{globals.map(({ id, title, label, waiting, Icon, path, now }) => (
				<a
					aria-current={now ? "page" : undefined}
					aria-label={label}
					className={styles.global}
					data-studio-global={id}
					href={href(path)}
					key={id}
					title={title}
				>
					<Icon />
					{waiting > 0 ? <span aria-hidden="true" className={styles.dot} data-studio-waiting={waiting} /> : null}
				</a>
			))}
		</nav>
	);
}

/** Keeps `card` under the app in use, gliding as it changes. */
function useLifted(list: RefObject<HTMLElement | null>, card: RefObject<HTMLElement | null>, key: string): void {
	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` is what moves it.
	useLayoutEffect(() => {
		const root = list.current;
		const lifted = card.current;
		if (root === null || lifted === null) return;
		const place = () => {
			const cell = root.querySelector<HTMLElement>("[aria-current]");
			lifted.toggleAttribute("data-on", cell !== null);
			if (cell === null) return;
			lifted.style.transform = `translateX(${cell.offsetLeft}px)`;
			lifted.style.inlineSize = `${cell.offsetWidth}px`;
		};
		place();
		const resized = new ResizeObserver(place);
		for (const cell of root.children) if (cell !== lifted) resized.observe(cell);
		return () => resized.disconnect();
	}, [list, card, key]);
}

/** Who needs the person, but for the session they look at. A press goes to the one that has waited longest. */
function NeedsYou() {
	const { t } = useMessages(messages);
	const links = useLinks();
	const here = useShownSession();
	const { rows: awake } = useCodings(useAwake());
	const waiting = awake.filter((row) => row.row !== here && moodOf(row) !== "working");
	const atHome = useApps().now === StudioHome;
	const first = waiting.at(-1);
	const go =
		first === undefined ? undefined : () => links.open({ kind: "workspace", workspace: first.row }, IN_CODING);
	useCommand(NextWaiting, go);
	// Home lists them.
	if (first === undefined || atHome) return null;
	const words = t("needCount", waiting.length);
	return (
		<button
			aria-label={`${words}: ${first.name}`}
			className={styles.needs}
			data-studio-needs={first.row}
			key={first.row}
			onClick={go}
			title={first.name}
			type="button"
		>
			<CreatureTile id={first.row} mood={moodOf(first)} stand="needs" />
			<span>{words}</span>
		</button>
	);
}
