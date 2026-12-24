// The title bar's end, the same on every page: who needs the person, the apps by name, what is no app's (`globals.ts`)
// and the account. Pi's own bar draws the rest.
import { IconButton } from "@earendil-works/elanor-react";
import {
	Apps,
	CheckIcon,
	homePath,
	Menu,
	navigate,
	PersonIcon,
	PiMark,
	useCommand,
	useLinkHref,
	useLinks,
	useMe,
	useMessages,
	useMessageText,
	useNarrowViewport,
	usePopup,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { MeModalRoute, type TitleBarViewProps, useSharedPhoneBar } from "@earendil-works/pi-roam/v1/web/chrome";
import { useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import { type RefObject, useLayoutEffect, useMemo, useRef } from "react";
import { moodOf, useAwake } from "./awake.ts";
import styles from "./bar.module.css";
import { GoHome, NextWaiting } from "./commands.ts";
import { CreatureTile } from "./creature.tsx";
import { BeforePage, usePageKey } from "./flight.tsx";
import { useGlobals } from "./globals.ts";
import { messages } from "./messages.ts";
import { useApps } from "./places.ts";
import { StudioHome } from "./plugin.ts";
import { useShownSession } from "./shown.ts";
import { SessionTitle } from "./title.tsx";
import { IN_CODING, useCodings } from "./whereabouts.ts";

/** Pi's own Home, which ours stands in for. */
const PI_HOME = "pi.home.app";

export function StudioBar(model: TitleBarViewProps) {
	const { BuiltIn, account } = model;
	const narrow = useNarrowViewport();
	const page = usePageKey();
	// A phone bar shared with the host has the host's own switcher and menu.
	if (useSharedPhoneBar()) return <BuiltIn {...model} />;
	return (
		<BuiltIn
			{...model}
			account={
				<>
					<BeforePage page={page} />
					<NeedsYou narrow={narrow} />
					{narrow ? <AppMenu /> : <AppTabs />}
					{narrow ? null : account}
				</>
			}
			// Home is the first of the apps; at the bar's start stands what is worked on.
			home={narrow ? null : <SessionTitle />}
		/>
	);
}

/** The apps in the order they are offered, Home first, each with where it was left. */
function useSwitch() {
	const text = useMessageText();
	const href = useLinkHref();
	const registered = useRegistry(Apps);
	const { now, before, at } = useApps();
	const apps = useMemo(() => {
		const listed = [...(registered?.byId.values() ?? [])].flatMap(({ value }) =>
			(value.listed && value.id !== PI_HOME) || value.id === StudioHome ? [value] : [],
		);
		return listed.sort((a, b) => Number(b.id === StudioHome) - Number(a.id === StudioHome));
	}, [registered]);
	return {
		apps: apps.map(({ id, title, icon }) => ({
			id,
			title: text(title),
			Icon: icon,
			now: id === now,
			path: id === StudioHome ? homePath([], StudioHome) : at(id),
			href: href(id === StudioHome ? homePath([], StudioHome) : at(id)),
		})),
		/** Home from anywhere, and from Home back to the app left for it. */
		toggle: () => {
			if (now === StudioHome) {
				if (before !== undefined) navigate(at(before));
				return;
			}
			navigate(homePath([], StudioHome));
		},
	};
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

/** A phone's: the Pi mark, under it the apps by name and the person. */
function AppMenu() {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const { apps, toggle } = useSwitch();
	const globals = useGlobals();
	const waiting = globals.some((each) => each.waiting > 0);
	const me = useMe();
	const account = useModalRouteHref();
	useCommand(GoHome, toggle);
	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger
				render={
					<IconButton aria-label={t("apps")} className={styles.mark} data-studio-apps="" hierarchy="tertiary" />
				}
			>
				<PiMark size={20} />
				{waiting ? <span aria-hidden="true" className={styles.dot} /> : null}
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={6}>
					<Menu.Popup className={styles.menu}>
						{apps.map(({ id, title, Icon, path, now }) => (
							<Menu.Item
								aria-current={now ? "page" : undefined}
								closeOnClick
								data-studio-app={id}
								endAdornment={now ? <CheckIcon /> : undefined}
								icon={<Icon />}
								key={id}
								onClick={() => {
									if (!now) navigate(path);
								}}
							>
								{title}
							</Menu.Item>
						))}
						{globals.length > 0 ? <Menu.Separator /> : null}
						{globals.map(({ id, title, label, waiting, Icon, path, now }) => (
							<Menu.Item
								aria-current={now ? "page" : undefined}
								aria-label={label}
								closeOnClick
								data-studio-global={id}
								endAdornment={now ? <CheckIcon /> : waiting > 0 ? waiting : undefined}
								icon={<Icon />}
								key={id}
								onClick={() => {
									if (!now) navigate(path);
								}}
							>
								{title}
							</Menu.Item>
						))}
						{me?.kind === "person" ? (
							<>
								<Menu.Separator />
								<Menu.Item
									closeOnClick
									data-studio-account=""
									icon={<PersonIcon />}
									onClick={() => navigate(account(MeModalRoute))}
								>
									{me.name}
								</Menu.Item>
							</>
						) : null}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

/** Who needs the person, but for the session they look at. A press goes to the one that has waited longest. */
function NeedsYou({ narrow }: { readonly narrow: boolean }) {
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
			{narrow ? null : <span>{words}</span>}
		</button>
	);
}
