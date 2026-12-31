// On a phone, Home has no list of its own to swipe in, as Coding has its sessions: a swipe right there brings the apps
// instead, from the left, as the dock has them. With many, the dock scrolls; here they stand one under another.
// The swipe starts inside the page, as Coding's does: the phone's own edge stays its Back. Back, a tap beside it or a
// swipe left closes it.
import { Drawer } from "@earendil-works/elanor-react";
import { useMessages, useNarrowViewport, useSheet } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect } from "react";
import styles from "./home-apps.module.css";
import { messages } from "./messages.ts";
import { useSwitch } from "./switch.ts";

/** Coding's swipe's (slide.ts): the same touches open both. */
const DECIDE = 6;
const ANGLE = 35;
const OPEN = 48;
/** The phone's own edge, its Back's. */
const EDGE = 20;
const OWN_DRAG = "input, textarea, select, [contenteditable=''], [contenteditable='true']";

export function HomeApps() {
	const narrow = useNarrowViewport();
	const sheet = useSheet();
	const open = sheet.isOpen("apps");
	const { open: show } = sheet;
	useSwipe(
		narrow && !open,
		useCallback(() => show("apps"), [show]),
	);
	if (!narrow) return null;
	return (
		<Drawer.Root onOpenChange={(now) => (now ? undefined : sheet.close())} open={open} swipeDirection="left">
			<Drawer.Portal>
				<Drawer.Backdrop />
				<Drawer.Viewport>
					<Drawer.Popup className={styles.drawer} data-studio-home-apps="" initialFocus={false}>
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
	return (
		<>
			<Drawer.Title className={styles.title}>{t("apps")}</Drawer.Title>
			<ul className={styles.list}>
				{apps.map(({ id, title, Icon, href, now }) => (
					<li key={id}>
						<a
							aria-current={now ? "page" : undefined}
							className={styles.app}
							data-studio-home-app={id}
							href={href}
							onClick={(event) => {
								// Home is here already.
								if (!now) return;
								event.preventDefault();
								close();
							}}
						>
							<span className={styles.tile}>
								<Icon />
							</span>
							<span className={styles.name}>{title}</span>
						</a>
					</li>
				))}
			</ul>
		</>
	);
}

/** Calls `onOpen` once a finger goes right across the page, while `enabled`. */
function useSwipe(enabled: boolean, onOpen: () => void) {
	useEffect(() => {
		if (!enabled) return;
		let start: { x: number; y: number } | undefined;
		let decided = false;
		const down = (event: TouchEvent) => {
			const touch = event.touches[0];
			const target = event.target;
			start = undefined;
			decided = false;
			if (event.touches.length !== 1 || touch === undefined || touch.clientX < EDGE) return;
			if (target instanceof Element && (target.closest(OWN_DRAG) || scrollerTakes(target))) return;
			start = { x: touch.clientX, y: touch.clientY };
		};
		const move = (event: TouchEvent) => {
			const touch = event.touches[0];
			if (start === undefined || touch === undefined) return;
			const dx = touch.clientX - start.x;
			const dy = touch.clientY - start.y;
			if (!decided) {
				if (Math.hypot(dx, dy) < DECIDE) return;
				decided = true;
				const across = Math.abs(dy) <= Math.abs(dx) * Math.tan((ANGLE * Math.PI) / 180);
				if (!across || dx < 0) {
					start = undefined;
					return;
				}
			}
			if (dx >= OPEN) {
				start = undefined;
				onOpen();
			}
		};
		const up = () => {
			start = undefined;
		};
		document.addEventListener("touchstart", down, { passive: true });
		document.addEventListener("touchmove", move, { passive: true });
		document.addEventListener("touchend", up, { passive: true });
		document.addEventListener("touchcancel", up, { passive: true });
		return () => {
			document.removeEventListener("touchstart", down);
			document.removeEventListener("touchmove", move);
			document.removeEventListener("touchend", up);
			document.removeEventListener("touchcancel", up);
		};
	}, [enabled, onOpen]);
}

/** Whether a sideways scroller under the finger (the dock's apps) takes the swipe. */
function scrollerTakes(target: Element): boolean {
	for (let element: Element | null = target; element !== null; element = element.parentElement) {
		if (element.scrollWidth - element.clientWidth < 1) continue;
		const overflow = getComputedStyle(element).overflowX;
		if (overflow === "auto" || overflow === "scroll") return true;
	}
	return false;
}
