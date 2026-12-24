// The arrow over the page. In a session it asks the session's worker which of the things on the page is best to press
// after the latest answer; anywhere else it points at the session that has waited longest. It is there until the person
// presses or types anything.
import { BACKGROUND_CONTEXT, PI_WORKSPACE, type SessionId, sessionOf } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld, usePageView, useSelection } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useRef, useState } from "react";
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
		const look = async () => {
			const now = latestAnswer(conversation);
			if (now !== answer) {
				answer = now;
				since = Date.now();
				asks = 0;
				seen = new Set();
				done = false;
				setAim(undefined);
			}
			if (now === undefined || done || asking || isCovered() || document.hidden) return;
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
				if (link === undefined) return undefined;
				return before?.element === link ? before : { element: link, label: labelOf(link), after: undefined };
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

/** The arrow at `aim`, following it as the page moves; nothing while it is out of sight. */
function Drawn({ aim }: { readonly aim: Aim }) {
	const [arrow, setArrow] = useState<Arrow>();
	const last = useRef("");
	useEffect(() => {
		let frame = 0;
		const draw = () => {
			frame = 0;
			const now =
				isShown(aim.element) && labelOf(aim.element) === aim.label && !isCovered() ? along(aim) : undefined;
			const said = JSON.stringify(now) ?? "";
			if (said === last.current) return;
			last.current = said;
			setArrow(now);
		};
		const soon = () => {
			frame ||= requestAnimationFrame(draw);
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
	if (arrow === undefined) return null;
	return createPortal(
		<svg aria-hidden="true" className={styles.next} data-tung-next={aim.label}>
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
