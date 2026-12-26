// The foot of a chat on a phone. At rest Pi's own message box is a small pill at the end of one row that lies over the
// chat: a keyboard, a plugin's microphone, Stop while the agent works. The keyboard opens the whole of it, which goes again
// once a person leaves it; with something written it stays as it is. Nothing is a second box or draft: it is Pi's
// that is shown so, by one mark on the conversation (`data-studio-chat`), and all else is style (`chat-foot.module.css`).
// The line under it (model, place, figures) is seen when the person wants it (`line-switch.tsx`), or while something it
// opened stands on it, as Choose model does.
import { Composer, IconButton } from "@earendil-works/elanor-react";
import { createPortal, KeyboardIcon, useMessages, useSheet } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { AttacherProps } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	useCallback,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import styles from "./chat-foot.module.css";
import { expectKeyboard } from "./keyboard.ts";
import { LineShown } from "./line-shown.ts";
import { messages } from "./messages.ts";
import { atItsEnd, listOf, smoothly } from "./smooth.ts";

/** Under a thumb: a narrow window with a mouse has room for a keyboard of its own, and stays Pi's. */
const PHONE = "(width < 48rem) and (pointer: coarse)";
/** A finger that goes further than this scrolls. */
const SCROLLS = 10;
/** What closes on the line is gone from the page within this, so the line stays under it. */
const CLOSES_MS = 200;

const watchPhone = (changed: () => void) => {
	const query = matchMedia(PHONE);
	query.addEventListener("change", changed);
	return () => query.removeEventListener("change", changed);
};
const isPhone = () => matchMedia(PHONE).matches;

/** In every message box, as a part that attaches nothing: Pi gives a plugin no other place inside one that takes no room. */
export function ChatFoot({ report }: AttacherProps) {
	const { t } = useMessages(messages);
	const phone = useSyncExternalStore(watchPhone, isPhone);
	const [foot, setFoot] = useState<HTMLElement>();
	const find = useCallback(
		(mark: HTMLElement | null) => setFoot(mark?.closest<HTMLElement>("[data-main-foot]") ?? undefined),
		[],
	);
	useEffect(() => report({ kind: "none", why: t("attachesNothing") }), [report, t]);
	return (
		<>
			<span hidden ref={find} />
			{phone && foot !== undefined ? <Foot foot={foot} /> : null}
		</>
	);
}

function Foot({ foot }: { readonly foot: HTMLElement }) {
	const { t } = useMessages(messages);
	const { empty } = Composer.useStatus();
	const written = Composer.useValue((value) => value);
	const sheet = useSheet();
	const [open, setOpen] = useState(!empty);
	const [wanted] = usePreference(LineShown);
	/** Back closes it before it leaves the chat. Begun before anything moves, as Pi notes where the chat stands then. */
	const enter = useEffectEvent(() => sheet.open("box", { ended: () => close() }));
	const leant = useLeantOn(foot, () => enter());
	const keys = useKeysPlace(foot);
	const chat = foot.closest<HTMLElement>("[data-attach-drop] > *") ?? undefined;
	const state = open ? "open" : "rest";

	useLayoutEffect(() => {
		foot.dataset.studioChat = state;
		return () => foot.removeAttribute("data-studio-chat");
	}, [foot, state]);
	useLayoutEffect(() => {
		foot.toggleAttribute("data-studio-line", wanted || leant);
		return () => foot.removeAttribute("data-studio-line");
	}, [foot, wanted, leant]);
	const fit = useRoom(foot, chat);

	/** `keyboard`: the phone's comes with it. */
	const begin = useEffectEvent((keyboard = false) => {
		enter();
		// By the page and not by what is drawn next: an iPhone brings its keyboard only for what has the focus by the press's
		// own end, so all of this is there before that.
		if (foot.dataset.studioChat === "open") {
			if (keyboard) expectKeyboard(true);
			return;
		}
		smoothly(() => {
			foot.dataset.studioChat = "open";
			if (keyboard) expectKeyboard(true);
			fit();
		}, foot);
		setOpen(true);
	});
	const close = useEffectEvent(() => {
		textOf(foot)?.blur();
		if (!empty) {
			expectKeyboard(false);
			sheet.close();
			return;
		}
		smoothly(() => {
			foot.dataset.studioChat = "rest";
			expectKeyboard(false);
			fit();
		}, foot);
		setOpen(false);
	});
	/** Not as something opens over it, which its end would take along: it is in the page's history before that. */
	const leave = useEffectEvent(() => open && !isUnder(foot) && close());
	const write = () => {
		begin(true);
		const field = textOf(foot);
		field?.focus({ preventScroll: true });
		if (field === null || field === undefined) return;
		getSelection()?.selectAllChildren(field);
		getSelection()?.collapseToEnd();
	};

	useEffect(() => {
		if (!open && !leant) sheet.close();
	}, [open, leant, sheet.close]);

	// What a plugin, a quote or a file put into it is there to be seen. Sent, with the cursor elsewhere, it is done with.
	const before = useRef(written);
	useLayoutEffect(() => {
		if (before.current === written) return;
		before.current = written;
		// Not at once: what is put in may be taken out again by the same press.
		const settled = setTimeout(() => {
			if (!empty) begin();
			else if (document.activeElement !== textOf(foot)) leave();
		});
		return () => clearTimeout(settled);
	}, [foot, written, empty]);

	useEffect(() => {
		const listening = new AbortController();
		const { signal } = listening;
		foot.addEventListener("focusin", ({ target }) => target === textOf(foot) && begin(true), { signal });
		foot.addEventListener(
			"focusout",
			() => setTimeout(() => document.hasFocus() && !foot.contains(document.activeElement) && left()),
			{ signal },
		);
		// What stands over the box and is beside it now shows all it has in the open box.
		foot.addEventListener(
			"click",
			({ target }) =>
				target instanceof Element &&
				target.closest("button, a") === null &&
				target.closest("[data-composer] > [data-studio-rests='']") !== null &&
				begin(),
			{ signal },
		);
		// As the press begins, which may take the cursor away by itself.
		let writing = false;
		chat?.addEventListener(
			"pointerdown",
			() => {
				writing = document.activeElement === textOf(foot);
			},
			{ signal, capture: true },
		);
		const outside = ({ target }: Event) => target instanceof Element && !foot.contains(target) && target;
		chat?.addEventListener(
			"click",
			(event) => {
				const at = outside(event);
				if (!at || at.closest("button, a, [role='button'], input, textarea") !== null) return;
				// It leaves the box, and does nothing else.
				if (writing) event.stopPropagation();
				leave();
			},
			{ signal },
		);
		let from: Touch | undefined;
		chat?.addEventListener(
			"touchstart",
			(event) => {
				from = event.touches[0];
			},
			{ signal, passive: true },
		);
		chat?.addEventListener(
			"touchmove",
			(event) => {
				const now = event.touches[0];
				if (!outside(event) || from === undefined || now === undefined) return;
				if (Math.abs(now.clientY - from.clientY) > SCROLLS) left();
			},
			{ signal, passive: true },
		);
		// The keyboard put down (`keyboard.ts`), which may leave the focus where it is.
		const root = document.documentElement;
		let was = root.dataset.studioKeyboard;
		const keyboard = new MutationObserver(() => {
			const now = root.dataset.studioKeyboard;
			if (now === "left" || (was === "beside" && now === undefined)) leave();
			was = now;
		});
		keyboard.observe(root, { attributes: true, attributeFilter: ["data-studio-keyboard"] });
		signal.addEventListener("abort", () => keyboard.disconnect());
		return () => listening.abort();
	}, [foot, chat]);
	const left = useEffectEvent(() => empty && leave());

	return keys === undefined
		? null
		: createPortal(
				<IconButton
					aria-label={t("write")}
					className={styles.keyboard}
					data-studio-write=""
					hierarchy="tertiary"
					onClick={write}
				>
					<KeyboardIcon />
				</IconButton>,
				keys,
			);
}

const textOf = (foot: HTMLElement) => foot.querySelector<HTMLElement>("[data-message]");

/**
 * Has the foot lie over the chat, which keeps that much room at its list's end; the open box, which is higher, takes the
 * rest from the list's own height. Answers what looks at it again at once.
 */
function useRoom(foot: HTMLElement, chat: HTMLElement | undefined): () => void {
	const room = useMemo(() => roomFor(foot, chat), [foot, chat]);
	useLayoutEffect(() => {
		room.takes();
		const resized = new ResizeObserver(room.fits);
		resized.observe(foot, { box: "border-box" });
		return () => {
			resized.disconnect();
			room.leaves();
		};
	}, [foot, room]);
	return room.fits;
}

function roomFor(foot: HTMLElement, chat: HTMLElement | undefined) {
	const host = foot.parentElement?.parentElement;
	let small = 0;
	const fit = () => {
		// What Coding has over the box stands out of it.
		const line = foot.querySelector<HTMLElement>(":scope > :has(> [data-coding-here])");
		const over = Math.min(0, line?.offsetTop ?? 0);
		const high = foot.offsetHeight - over;
		const open = foot.dataset.studioChat === "open";
		// Not as the box opens: all rows of a list are drawn anew by such a word.
		if (!open && small !== high) {
			small = high;
			chat?.style.setProperty("--transcript-dock-overlap", `${high}px`);
		}
		listOf(foot)?.style.setProperty("margin-block-end", open ? `${Math.max(0, high - small)}px` : "0px");
	};
	return {
		takes: () =>
			atItsEnd(foot, () => {
				// The room at the list's end first: higher without it, the list would be short of its end for a moment, which Pi takes
				// for a person who scrolled away.
				fit();
				chat?.style.setProperty("position", "relative");
				host?.classList.add(styles.over ?? "");
			}),
		fits: () => atItsEnd(foot, fit),
		leaves: () => {
			host?.classList.remove(styles.over ?? "");
			chat?.style.removeProperty("position");
			chat?.style.removeProperty("--transcript-dock-overlap");
			listOf(foot)?.style.removeProperty("margin-block-end");
			small = 0;
		},
	};
}

/** Whether a menu of the box, or a sheet, is over it. Pi keeps a phone's sidebar on the page as one too, out at its side. */
const isUnder = (foot: HTMLElement) =>
	foot.querySelector("[aria-expanded='true'], [data-popup-open]") !== null ||
	[...document.querySelectorAll("[role='dialog']")].some(
		(each) => each.checkVisibility() && each.getBoundingClientRect().left >= 0,
	);

/** An element of ours at the start of the box's own buttons: more than two of plugins' go behind a "…" there. */
function useKeysPlace(foot: HTMLElement): HTMLElement | undefined {
	const [place, setPlace] = useState<HTMLElement>();
	useEffect(() => {
		const row = foot.querySelector('[data-composer-field] > [class*="_composer_controls"]');
		if (row === null) return;
		const made = document.createElement("span");
		made.className = styles.keys ?? "";
		row.prepend(made);
		setPlace(made);
		return () => made.remove();
	}, [foot]);
	return place;
}

/** Whether something is open that stands on the line under the box: it needs the line to stand on. */
function useLeantOn(foot: HTMLElement, begins: () => void): boolean {
	const [leant, setLeant] = useState(false);
	const begin = useEffectEvent(begins);
	useEffect(() => {
		let gone: ReturnType<typeof setTimeout> | undefined;
		const look = () => {
			clearTimeout(gone);
			if (foot.querySelector("[data-composer-footer] [aria-expanded='true']") !== null) {
				begin();
				setLeant(true);
			} else gone = setTimeout(() => setLeant(false), CLOSES_MS);
		};
		const opened = new MutationObserver(look);
		opened.observe(foot, { attributes: true, attributeFilter: ["aria-expanded"], subtree: true });
		return () => {
			clearTimeout(gone);
			opened.disconnect();
		};
	}, [foot]);
	return leant;
}
