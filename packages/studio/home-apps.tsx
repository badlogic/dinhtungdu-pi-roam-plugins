// On a phone, Home has no list of its own as Coding has its sessions: the same swipe there slides Home off the apps, as
// the dock has them, the list lying still under it as Coding's does (`slide.ts` moves the page for both). Back, a tap on
// the page or a swipe left closes it.
import { Drawer } from "@earendil-works/elanor-react";
import { useLinkHref, useMessages, useNarrowViewport, useSheet } from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, useEffect, useState } from "react";
import { useGlobals } from "./globals.ts";
import styles from "./home-apps.module.css";
import { messages } from "./messages.ts";
import { SLIDE_LIST, SLIDE_OPEN } from "./slide.ts";
import { useSwitch } from "./switch.ts";

export function HomeApps() {
	const narrow = useNarrowViewport();
	const sheet = useSheet();
	const open = sheet.isOpen("apps");
	const { open: show } = sheet;
	// The list comes once the drawer's portal is there, after this mounts.
	const [list, setList] = useState<HTMLDivElement | null>(null);
	useEffect(() => {
		const opened = () => show("apps");
		list?.addEventListener(SLIDE_OPEN, opened);
		return () => list?.removeEventListener(SLIDE_OPEN, opened);
	}, [show, list]);
	if (!narrow) return null;
	return (
		<Drawer.Root onOpenChange={(now) => (now ? undefined : sheet.close())} open={open} swipeDirection="left">
			<Drawer.Portal keepMounted>
				<Drawer.Backdrop />
				<Drawer.Viewport>
					<Drawer.Popup
						className={styles.drawer}
						data-studio-home-apps={open ? "" : undefined}
						initialFocus={false}
						ref={setList}
						{...{ [SLIDE_LIST]: "" }}
					>
						<AppsList close={() => sheet.close()} />
					</Drawer.Popup>
				</Drawer.Viewport>
			</Drawer.Portal>
		</Drawer.Root>
	);
}

function AppsList({ close }: { readonly close: () => void }) {
	const { t } = useMessages(messages);
	const { apps } = useSwitch();
	const href = useLinkHref();
	const settings = useGlobals().find((each) => each.id === "settings");
	return (
		<>
			<Drawer.Title className={styles.title}>{t("apps")}</Drawer.Title>
			<ul className={styles.list}>
				{apps.map(({ id, title, Icon, href, now }) => (
					<Place
						close={close}
						href={href}
						Icon={Icon}
						key={id}
						mark={{ "data-studio-home-app": id }}
						now={now}
						title={title}
					/>
				))}
			</ul>
			{settings === undefined ? null : (
				<ul className={styles.list}>
					<Place
						close={close}
						href={href(settings.path)}
						Icon={settings.Icon}
						mark={{ "data-studio-home-app": "settings" }}
						now={settings.now}
						title={settings.title}
					/>
				</ul>
			)}
		</>
	);
}

function Place({
	title,
	Icon,
	href,
	now,
	mark,
	close,
}: {
	readonly title: string;
	readonly Icon: ComponentType;
	readonly href: string;
	readonly now: boolean;
	readonly mark: Readonly<Record<`data-${string}`, string>>;
	readonly close: () => void;
}) {
	return (
		<li>
			<a
				{...mark}
				aria-current={now ? "page" : undefined}
				className={styles.app}
				href={href}
				onClick={(event) => {
					// It is here already.
					if (!now) return;
					event.preventDefault();
					close();
				}}
			>
				<Icon />
				<span>{title}</span>
			</a>
		</li>
	);
}
