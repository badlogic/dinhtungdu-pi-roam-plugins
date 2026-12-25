// A phone's bar at its foot, for going quickly between what matters: Home under the Pi mark, the apps, and the Inbox with
// how many wait in it. By their icons alone and low, as it is under every page. The ends stay; between them the apps go
// along under the finger once there are more than fit. What is seldom needed is the person's menu at the head (`bar.tsx`).
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { homePath, navigate, useCommand, useLinkHref, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, type CSSProperties, type MouseEvent, useEffect, useRef } from "react";
import { GoHome } from "./commands.ts";
import styles from "./dock.module.css";
import { useGlobals } from "./globals.ts";
import { useKeyboardTakesRoom } from "./keyboard.ts";
import { messages } from "./messages.ts";
import { StudioHome } from "./plugin.ts";
import { useSwitch } from "./switch.ts";

type Place = {
	readonly label: string;
	readonly waiting?: number;
	readonly Icon: ComponentType;
	readonly href: string;
	readonly now: boolean;
	readonly mark: Readonly<Record<`data-${string}`, string>>;
	/** What a press does where it is shown already. */
	readonly again: () => void;
};

export function Dock() {
	const { t } = useMessages(messages);
	const { apps, toggle } = useSwitch();
	const href = useLinkHref();
	const inbox = useGlobals().find((each) => each.id === "inbox");
	const typing = useKeyboardTakesRoom();
	const list = useRef<HTMLDivElement>(null);
	useCommand(GoHome, toggle);
	const places = apps.map(({ id, title, Icon, href, now }) => ({
		id,
		label: title,
		Icon,
		href,
		now,
		mark: { "data-studio-app": id },
		again: id === CodingApp ? openList : id === StudioHome ? toTop : () => navigate(homePath([], id)),
	}));
	const home = places.find((place) => place.id === StudioHome);
	const between = places.filter((place) => place !== home);
	const now = between.find((place) => place.now)?.id;
	// The app shown is in sight.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `now` is what moves it.
	useEffect(() => {
		const root = list.current;
		const cell = root?.querySelector<HTMLElement>("[aria-current]");
		if (root === null || cell === null || cell === undefined) return;
		const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
		const middle = cell.offsetLeft + cell.offsetWidth / 2 - root.clientWidth / 2;
		root.scrollTo({ left: middle, behavior: still ? "auto" : "smooth" });
	}, [now, between.length]);
	const cells: CSSProperties & Record<`--${string}`, number> = { "--places": between.length + 2 };
	return (
		<nav aria-label={t("goTo")} className={styles.dock} data-studio-dock="" hidden={typing} style={cells}>
			{home === undefined ? null : <Tab place={home} />}
			<div className={styles.apps} data-studio-dock-apps="" ref={list}>
				{between.map((place) => (
					<Tab key={place.id} place={place} />
				))}
			</div>
			{inbox === undefined ? null : (
				<Tab place={{ ...inbox, href: href(inbox.path), mark: { "data-studio-global": inbox.id }, again: toTop }} />
			)}
		</nav>
	);
}

/** Coding's sessions and projects, by the button Pi has for them at the page's head. */
function openList(): void {
	document.querySelector<HTMLElement>("[data-coding-rail-open]")?.click();
}

function toTop(): void {
	document.querySelector("[data-frame] > main")?.scrollTo({ top: 0, behavior: "smooth" });
}

/** More than this is many. */
const MANY = 99;

function Tab({ place }: { readonly place: Place }) {
	const { label, waiting = 0, Icon, href, now, mark, again } = place;
	const press = (event: MouseEvent) => {
		if (!now) return;
		event.preventDefault();
		again();
	};
	return (
		<a
			{...mark}
			aria-current={now ? "page" : undefined}
			aria-label={label}
			className={styles.tab}
			draggable={false}
			href={href}
			onClick={press}
		>
			<Icon />
			{waiting > 0 ? (
				<span aria-hidden="true" className={styles.count} data-studio-waiting={waiting}>
					{waiting > MANY ? `${MANY}+` : waiting}
				</span>
			) : null}
		</a>
	);
}
