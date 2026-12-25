// A phone's way round, where its thumb is: every app and what is no app's, each by its icon and its name, one press away
// and the same under every page. What an app has inside stays with it: Coding's sessions are in its list, which a press
// on Coding opens once it is the one shown. It makes room while a keyboard is up.
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	CheckIcon,
	homePath,
	Menu,
	MoreHorizIcon,
	navigate,
	useCommand,
	useLinkHref,
	useMessages,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, type MouseEvent, useRef } from "react";
import { GoHome } from "./commands.ts";
import styles from "./dock.module.css";
import { useGlobals } from "./globals.ts";
import { useKeyboardTakesRoom } from "./keyboard.ts";
import { useLifted } from "./lifted.ts";
import { messages } from "./messages.ts";
import { useSwitch } from "./switch.ts";

/** A place of the dock: an app, or what is no app's. */
type Place = {
	readonly id: string;
	readonly title: string;
	readonly label: string;
	readonly waiting: number;
	readonly Icon: ComponentType;
	readonly path: string;
	readonly now: boolean;
	readonly mark: Readonly<Record<`data-${string}`, string>>;
	/** What a press does where it is shown already. */
	readonly again: () => void;
};

/** As many as a thumb tells apart in a phone's width; with more, the last holds the rest. */
const MOST = 5;

export function Dock() {
	const { t } = useMessages(messages);
	const { apps, toggle } = useSwitch();
	const globals = useGlobals();
	const typing = useKeyboardTakesRoom();
	const list = useRef<HTMLElement>(null);
	const card = useRef<HTMLSpanElement>(null);
	useCommand(GoHome, toggle);
	const places: readonly Place[] = [
		...apps.map(({ id, title, Icon, path, now }) => ({
			id,
			title,
			label: title,
			waiting: 0,
			Icon,
			path,
			now,
			mark: { "data-studio-app": id },
			again: id === CodingApp ? openList : () => navigate(homePath([], id)),
		})),
		...globals.map((each) => ({ ...each, mark: { "data-studio-global": each.id }, again: () => {} })),
	];
	const shown = places.length > MOST ? places.slice(0, MOST - 1) : places;
	const rest = places.slice(shown.length);
	const now = places.find((place) => place.now)?.id;
	useLifted(list, card, `${now} ${places.length} ${typing}`);
	return (
		<nav aria-label={t("goTo")} className={styles.dock} data-studio-dock="" hidden={typing} ref={list}>
			<span aria-hidden="true" className={styles.lifted} ref={card} />
			{shown.map((place) => (
				<Tab key={place.id} place={place} />
			))}
			{rest.length === 0 ? null : <Rest places={rest} />}
		</nav>
	);
}

/** Coding's sessions and projects, by the button Pi has for them at the page's head. */
function openList(): void {
	document.querySelector<HTMLElement>("[data-coding-rail-open]")?.click();
}

function Tab({ place }: { readonly place: Place }) {
	const { title, label, waiting, Icon, path, now, mark, again } = place;
	const href = useLinkHref();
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
			href={href(path)}
			onClick={press}
		>
			<Icon />
			<span>{title}</span>
			{waiting > 0 ? <span aria-hidden="true" className={styles.dot} data-studio-waiting={waiting} /> : null}
		</a>
	);
}

/** Those there is no room for, by name. */
function Rest({ places }: { readonly places: readonly Place[] }) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger
				render={
					<button
						aria-current={places.some((place) => place.now) ? "page" : undefined}
						className={styles.tab}
						data-studio-rest=""
						type="button"
					/>
				}
			>
				<MoreHorizIcon />
				<span>{t("rest")}</span>
				{places.some((place) => place.waiting > 0) ? <span aria-hidden="true" className={styles.dot} /> : null}
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="end" side="top" sideOffset={6}>
					<Menu.Popup>
						{places.map(({ id, title, label, waiting, Icon, path, now, mark, again }) => (
							<Menu.Item
								{...mark}
								aria-current={now ? "page" : undefined}
								aria-label={label}
								closeOnClick
								endAdornment={now ? <CheckIcon /> : waiting > 0 ? waiting : undefined}
								icon={<Icon />}
								key={id}
								onClick={() => (now ? again() : navigate(path))}
							>
								{title}
							</Menu.Item>
						))}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
