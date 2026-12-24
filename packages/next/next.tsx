// The arrow over the page. In a session it asks the session's worker which of the things on the page is best to press
// after the latest answer; anywhere else it points at the session that has waited longest. It is there until the person
// presses or types anything.
import { BACKGROUND_CONTEXT, PI_WORKSPACE, type SessionId, sessionOf } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld, usePageView, useSelection } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Next } from "./contract.ts";
import styles from "./next.module.css";
import { endOf, isCovered, isShown, labelOf, latestAnswer, type Pressable, pressables } from "./page.ts";
import { type Arrow, arrowOf, startOf, tipAt } from "./pen.ts";
import { nextPlugin } from "./plugin.ts";
import { Waiting } from "./waiting.ts";

/** How long the page must be still before it is read: answers, cards and suggestions come in one after another. */
const STILL = 700;
/** How long after an answer something new on the page is worth asking again for, and how often that is done. */
const ARRIVING = 20_000;
const ASKS_MAX = 3;

export function NextStep() {
	const page = usePageView();
	const last = page.kind === "app" || page.kind === "target" ? page.path.at(-1) : undefined;
	if (last?.kind === SessionWorkspace.name)
		return <InSession key={last.workspace} session={sessionOf(last.workspace)} />;
	return <Elsewhere />;
}

const NO_READ = [] as const;

function InSession({ session }: { readonly session: SessionId }) {
	const main = useMainConversation(session);
	if (main.kind !== "ready") return null;
	return <AfterAnswer conversation={main.main} key={main.main} session={session} />;
}

/** What to press, and what it follows from. */
type Aim = { readonly element: HTMLElement; readonly label: string; readonly after: HTMLElement | undefined };

function AfterAnswer({
	session,
	conversation,
}: {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}) {
	const hold = useHeld(Next, { session, conversation }, NO_READ);
	const pick = hold.kind === "ready" ? hold.held.can.send?.pick : undefined;
	const [aim, setAim] = useState<Aim>();
	useEffect(() => {
		if (pick === undefined) return;
		let ended = false;
		/** The answer looked at: what was on the page then, how often it was asked about, whether the person went on. */
		let answer: HTMLElement | undefined;
		let since = 0;
		let asks = 0;
		let seen = new Set<string>();
		let done = false;
		let asking = false;
		/** What the arrow is at: it stays there for this answer, whatever else comes into sight as the person scrolls. */
		let aimed: HTMLElement | undefined;
		const look = async () => {
			const now = latestAnswer(conversation);
			if (now !== answer) {
				answer = now;
				since = Date.now();
				asks = 0;
				seen = new Set();
				done = false;
				aimed = undefined;
				setAim(undefined);
			}
			if (now === undefined || done || asking || aimed?.isConnected || isCovered() || document.hidden) return;
			const things = pressables(now);
			const fresh = things.some(({ label }) => !seen.has(label));
			if (!fresh || asks >= ASKS_MAX || (asks > 0 && Date.now() - since > ARRIVING)) return;
			asking = true;
			const picked = await pick(
				{ actions: things.map(({ label, place }) => ({ label, place })) },
				BACKGROUND_CONTEXT,
			).catch(() => undefined);
			asking = false;
			if (ended || done || answer !== now) return;
			// Asked again once the page is still: the agent went on.
			if (picked === undefined || picked.kind === "working") return;
			asks++;
			for (const { label } of things) seen.add(label);
			const thing: Pressable | undefined = picked.at === null ? undefined : things[picked.at];
			aimed = thing?.element;
			setAim(thing && { element: thing.element, label: thing.label, after: now });
			// What came in meanwhile.
			still();
		};
		const still = onceStill(look);
		const stop = onGoingOn(() => {
			done = true;
			setAim(undefined);
		});
		return () => {
			ended = true;
			still.end();
			stop();
		};
	}, [pick, conversation]);
	return aim === undefined ? null : <Drawn aim={aim} />;
}

const LIST = { workspace: PI_WORKSPACE, screen: nextPlugin.id("next") };

function Elsewhere() {
	const waiting = useSelection(Waiting, LIST);
	const ids = waiting.kind === "ready" ? waiting.rows.map((row) => row.row).join(" ") : "";
	const [aim, setAim] = useState<Aim>();
	useEffect(() => {
		let done = false;
		const look = () => {
			if (done) return;
			// The first of them the page shows a way to.
			const link = isCovered() ? undefined : ids.split(" ").flatMap(linksTo)[0];
			setAim((before) => {
				// It stays where it is while that one waits, in sight or not.
				if (before?.element.isConnected && ids.split(" ").some((id) => id !== "" && isLinkTo(before.element, id)))
					return before;
				if (link === undefined) return undefined;
				return { element: link, label: labelOf(link), after: undefined };
			});
		};
		const still = onceStill(look);
		const stop = onGoingOn(() => {
			done = true;
			setAim(undefined);
		});
		return () => {
			still.end();
			stop();
		};
	}, [ids]);
	return aim === undefined ? null : <Drawn aim={aim} />;
}

const isLinkTo = (element: HTMLElement, id: string) => element.getAttribute("href")?.includes(id) === true;

/** The links to session `id` in sight, those in the page itself before a sidebar's. */
function linksTo(id: string): HTMLElement[] {
	if (id === "") return [];
	const links = [...document.querySelectorAll<HTMLElement>(`a[href*="${CSS.escape(id)}"]`)].filter(isShown);
	return links.sort((a, b) => Number(a.closest("nav, aside") !== null) - Number(b.closest("nav, aside") !== null));
}

/** Runs `look` each time the page has been still for a while, and once at first. Called, it waits anew. */
function onceStill(look: () => void): (() => void) & { readonly end: () => void } {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const wait = () => {
		clearTimeout(timer);
		timer = setTimeout(look, STILL);
	};
	const changes = new MutationObserver(wait);
	changes.observe(document.body, { childList: true, characterData: true, subtree: true });
	document.addEventListener("visibilitychange", wait);
	wait();
	const end = () => {
		clearTimeout(timer);
		changes.disconnect();
		document.removeEventListener("visibilitychange", wait);
	};
	return Object.assign(wait, { end });
}

/** Calls `then` once the person presses or types something: they know where they go. Scrolling is still reading. */
function onGoingOn(then: () => void): () => void {
	const options = { capture: true };
	window.addEventListener("click", then, options);
	window.addEventListener("keydown", then, options);
	return () => {
		window.removeEventListener("click", then, options);
		window.removeEventListener("keydown", then, options);
	};
}

/** An arrow as drawn, and where the thing it points at was then, in a window that wide. */
type Sketch = { readonly arrow: Arrow; readonly left: number; readonly top: number; readonly width: number };
type Placed = { readonly arrow: Arrow; readonly x: number; readonly y: number; readonly shown: boolean };

/**
 * The arrow at `aim`. Drawn once: it keeps its shape and its place at what it points at while the person scrolls, and
 * goes only where that goes. Out of sight it is hidden, not taken away, so it comes back as it was. Only another width
 * of the window lays the page out anew, and draws it again.
 */
function Drawn({ aim }: { readonly aim: Aim }) {
	const [placed, setPlaced] = useState<Placed>();
	useEffect(() => {
		let frame = 0;
		let sketch: Sketch | undefined;
		const place = () => {
			frame = 0;
			const shown = isShown(aim.element) && labelOf(aim.element) === aim.label && !isCovered();
			if (!shown) {
				setPlaced((before) => (before?.shown ? { ...before, shown } : before));
				return;
			}
			const { left, top } = aim.element.getBoundingClientRect();
			if (sketch?.width !== innerWidth) sketch = { arrow: along(aim), left, top, width: innerWidth };
			const { arrow } = sketch;
			const [x, y] = [left - sketch.left, top - sketch.top];
			setPlaced((before) =>
				before?.shown && before.arrow === arrow && before.x === x && before.y === y
					? before
					: { arrow, x, y, shown },
			);
		};
		const soon = () => {
			frame ||= requestAnimationFrame(place);
		};
		const changes = new MutationObserver(soon);
		changes.observe(document.body, { childList: true, attributes: true, subtree: true });
		window.addEventListener("scroll", soon, { capture: true, passive: true });
		window.addEventListener("resize", soon);
		// A page still settling (an image, a font) moves without telling.
		const beat = setInterval(soon, 500);
		soon();
		return () => {
			cancelAnimationFrame(frame);
			clearInterval(beat);
			changes.disconnect();
			window.removeEventListener("scroll", soon, { capture: true });
			window.removeEventListener("resize", soon);
		};
	}, [aim]);
	if (placed === undefined) return null;
	const { arrow, x, y, shown } = placed;
	return createPortal(
		<svg
			aria-hidden="true"
			className={styles.next}
			data-tung-next={shown ? aim.label : undefined}
			key={arrow.shaft}
			style={{ translate: `${x}px ${y}px`, visibility: shown ? undefined : "hidden" }}
		>
			<path d={arrow.shaft} pathLength={1} />
			<path d={arrow.head} pathLength={1} />
		</svg>,
		document.body,
	);
}

function along({ element, after }: Aim): Arrow {
	const box = element.getBoundingClientRect();
	// A row's end lies past the window's on a phone.
	const target = { left: box.left, top: box.top, right: Math.min(box.right, innerWidth), bottom: box.bottom };
	const from = after?.isConnected ? endOf(after) : undefined;
	const tip = tipAt(target, from, innerWidth);
	return arrowOf(startOf(tip, target, from, innerWidth), tip);
}
