// A phone's way round, where its thumb is: Home, the sessions as their creatures, and the apps under the Pi mark. The same
// strip under every page, so going anywhere starts from one place; it makes room while a keyboard is up.
import { IconButton } from "@earendil-works/elanor-react";
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import {
	CheckIcon,
	Menu,
	navigate,
	PersonIcon,
	PiMark,
	useCommand,
	useLinks,
	useMe,
	useMessages,
	usePopup,
	useSelection,
} from "@earendil-works/pi-roam/v1/web";
import { MeModalRoute } from "@earendil-works/pi-roam/v1/web/chrome";
import { useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useMemo, useRef, useState } from "react";
import { MOOD_WORDS, moodOf, type SessionRow, useAwake } from "./awake.ts";
import { GoHome } from "./commands.ts";
import { CreatureTile } from "./creature.tsx";
import styles from "./dock.module.css";
import { useGlobals } from "./globals.ts";
import { useHeldName } from "./hold.ts";
import { useKeyboardTakesRoom } from "./keyboard.ts";
import { messages } from "./messages.ts";
import { StudioHome, studioPlugin } from "./plugin.ts";
import { RecentSessions } from "./sessions.ts";
import { useShownSession } from "./shown.ts";
import { useSwitch } from "./switch.ts";
import { IN_CODING, useCodings } from "./whereabouts.ts";

export function Dock() {
	const { t } = useMessages(messages);
	const { apps, toggle } = useSwitch();
	const typing = useKeyboardTakesRoom();
	const home = apps.find((each) => each.id === StudioHome);
	useCommand(GoHome, toggle);
	return (
		<nav aria-label={t("goTo")} className={styles.dock} data-studio-dock="" hidden={typing}>
			{home === undefined ? null : (
				<a
					aria-current={home.now ? "page" : undefined}
					aria-label={home.title}
					className={styles.home}
					data-studio-app={home.id}
					href={home.href}
				>
					<home.Icon />
				</a>
			)}
			<Sessions />
			<AppMenu apps={apps.filter((each) => each !== home)} />
		</nav>
	);
}

const LIST = { workspace: PI_WORKSPACE, screen: studioPlugin.id("dock") };
const NONE: readonly SessionRow[] = [];
/** More than fit, for a swipe along; the rest are in the list. */
const MANY = 14;

/** The sessions that need the person, who has waited longest first, then the others, the latest first. */
function useDocked(here: string | undefined): readonly SessionRow[] {
	const { rows: awake } = useCodings(useAwake());
	const recent = useSelection(RecentSessions, LIST);
	const { rows } = useCodings(recent.kind === "ready" ? recent.rows : NONE);
	const now = useMemo(() => {
		const waiting = awake.filter((row) => row.row !== here && moodOf(row) !== "working").reverse();
		const first = new Set(waiting.map((row) => row.row));
		const rest = rows.filter((row) => !first.has(row.row));
		const kept = rest.filter((row, at) => at < MANY - waiting.length || row.row === here);
		return { waiting: waiting.length, all: [...waiting, ...kept] };
	}, [awake, rows, here]);
	// An agent at work is touched all the time: none changes places for that, under a finger that is on its way.
	const ids = now.all.map((row) => row.row);
	const key = [here, ids.slice(0, now.waiting).join(), [...ids].sort().join()].join("|");
	const [order, setOrder] = useState({ key, ids });
	if (order.key !== key) setOrder({ key, ids });
	return useMemo(() => {
		const byId = new Map(now.all.map((row) => [row.row, row]));
		return (order.key === key ? order.ids : now.all.map((row) => row.row)).flatMap((id) => byId.get(id) ?? []);
	}, [now, order, key]);
}

function Sessions() {
	const { t } = useMessages(messages);
	const links = useLinks();
	const here = useShownSession();
	const rows = useDocked(here);
	const list = useRef<HTMLDivElement>(null);
	const held = useHeldName(list);
	const order = rows.map((row) => row.row).join();
	// At its start, where who waits stands, unless the session shown is further along.
	// biome-ignore lint/correctness/useExhaustiveDependencies: another session is shown, or it stands elsewhere now.
	useEffect(() => {
		const root = list.current;
		if (root === null) return;
		const cell = root.querySelector<HTMLElement>("[aria-current]");
		const end = cell === null ? 0 : cell.offsetLeft + cell.offsetWidth + ROOM - root.clientWidth;
		const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
		root.scrollTo({ left: Math.max(0, end), behavior: still ? "auto" : "smooth" });
	}, [here, order]);
	return (
		<>
			<div className={styles.sessions} ref={list}>
				{rows.map((row) => {
					const mood = moodOf(row);
					const said = mood === "asleep" ? "" : `, ${t(MOOD_WORDS[mood])}`;
					return (
						<a
							aria-current={row.row === here ? "page" : undefined}
							aria-label={`${row.name}${said}`}
							className={styles.session}
							data-held={held?.id === row.row ? "" : undefined}
							data-name={row.name}
							data-studio-docked={row.row}
							draggable={false}
							href={links.href({ kind: "workspace", workspace: row.row }, IN_CODING)}
							key={row.row}
						>
							<CreatureTile id={row.row} mood={mood} size={24} />
						</a>
					);
				})}
			</div>
			{held === undefined ? null : (
				<span aria-hidden="true" className={styles.name} data-studio-held="">
					{held.name}
				</span>
			)}
		</>
	);
}

/** What a creature keeps from the strip's ends, where it fades. */
const ROOM = 14;

/** The Pi mark, over it the other apps by name, what is no app's, and the person. */
function AppMenu({ apps }: { readonly apps: ReturnType<typeof useSwitch>["apps"] }) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const globals = useGlobals();
	const waiting = globals.some((each) => each.waiting > 0);
	const me = useMe();
	const account = useModalRouteHref();
	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger
				render={
					<IconButton aria-label={t("apps")} className={styles.end} data-studio-apps="" hierarchy="tertiary" />
				}
			>
				<PiMark size={22} />
				{waiting ? <span aria-hidden="true" className={styles.dot} /> : null}
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="end" side="top" sideOffset={6}>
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
