// Send, held: the message waits until the agent is done, where a tap sends it into the work under way. With no agent at
// work both are the same, and so is what a person sees.
import type { MentionWhere } from "@earendil-works/pi-roam/v1/mentions";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	type ConversationView,
	createPortal,
	type LiveState,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { AttacherProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { HOLD_MS, watchHolds } from "./hold.ts";
import { messages } from "./messages.ts";
import { pressQueue, useQueueKey } from "./queue.ts";
import styles from "./send-hold.module.css";

const COMPOSER = "[data-composer]";
const SEND = "[data-composer-send]";
/** In Send's place while an agent works and nothing is written. */
const STOP = "[data-composer-stop]";
/** On a composer whose agent works. */
const WORKS = "data-studio-works";

/** How far over Send its word stands at most: a finger lies on what is nearer. */
const LIFT = 60;

type Place = { readonly left: number; readonly top: number; readonly size: number; readonly lift: number };

/** On every page: a held Send queues, and shows that it will. */
export function SendHolds() {
	const { t } = useMessages(messages);
	const key = useQueueKey();
	const [sign, setSign] = useState<Place>();
	useEffect(() => {
		// Without a key for it, Pi's own long press stays, which has Queue in its menu.
		if (key === undefined) return;
		return watchHolds({
			of: (pressed) => {
				const send = pressed.closest<HTMLButtonElement>(`${SEND}, ${STOP}`);
				return send === null || send.disabled || send.matches("[data-disabled], [aria-disabled='true']")
					? undefined
					: send;
			},
			began: (send) => {
				if (send.matches(STOP) || send.closest(COMPOSER)?.hasAttribute(WORKS) !== true) return;
				const { left, top, width } = send.getBoundingClientRect();
				// Over the field, clear of its edge and of what is written; a tall one has it nearer.
				const field = send.closest("[data-composer-field]")?.getBoundingClientRect().top ?? top;
				setSign({ left, top, size: width, lift: Math.min(top - field + 8, LIFT) });
			},
			left: () => setSign(undefined),
			held: (send) => {
				setSign(undefined);
				const composer = send.closest(COMPOSER);
				// Meant for Send, it stops nobody.
				if (composer === null || send.matches(STOP)) return;
				if (composer.hasAttribute(WORKS)) navigator.vibrate?.(12);
				pressQueue(composer, key);
			},
		});
	}, [key]);
	if (sign === undefined) return null;
	const { left, top, size, lift } = sign;
	return createPortal(
		<div
			aria-hidden="true"
			className={styles.sign}
			data-studio-hold=""
			style={
				{
					left,
					top,
					inlineSize: size,
					blockSize: size,
					"--hold": `${HOLD_MS}ms`,
					"--lift": `${lift}px`,
				} as CSSProperties
			}
		>
			<svg aria-hidden="true" className={styles.ring} viewBox="0 0 40 40">
				<circle cx="20" cy="20" pathLength="1" r="18.5" />
				<circle cx="20" cy="20" pathLength="1" r="18.5" />
			</svg>
			<span className={styles.word}>{t("queue")}</span>
		</div>,
		document.body,
	);
}

const VIEW = ["view"] as const;

/**
 * Says of a session's composer whether its agent works. Pi gives a plugin a place in every composer of a session, with
 * the conversation it writes to, only as a way to attach files: this is one that attaches none.
 */
export function ComposerWorks({ where, report }: AttacherProps) {
	const { t } = useMessages(messages);
	const mark = useRef<HTMLSpanElement>(null);
	const id = useId();
	const works = useWorks(where);
	useEffect(() => report({ kind: "none", why: t("attachesNothing") }), [report, t]);
	useEffect(() => {
		const composer = mark.current?.parentElement?.querySelector(COMPOSER);
		if (!works || composer === null || composer === undefined) return;
		composer.setAttribute(WORKS, "");
		// Send comes and goes with what is written, as Stop has its place.
		const describe = () => composer.querySelector(SEND)?.setAttribute("aria-describedby", id);
		describe();
		const changes = new MutationObserver(describe);
		changes.observe(composer, { childList: true, subtree: true });
		return () => {
			changes.disconnect();
			composer.removeAttribute(WORKS);
			composer.querySelector(SEND)?.removeAttribute("aria-describedby");
		};
	}, [works, id]);
	return (
		<span hidden id={id} ref={mark}>
			{t("holdToQueue")}
		</span>
	);
}

/** Whether the agent works in the conversation written to: the composer holds the same one already. */
function useWorks({ session, conversation }: MentionWhere): boolean {
	const at = session === undefined || conversation === undefined ? undefined : { session, conversation };
	const feed = useHeld(AgentConversation, at, VIEW);
	if (feed.kind !== "ready") return false;
	const live = (feed.held.data.view as ConversationView | null)?.docs?.["pi.live"] as LiveState | undefined;
	return live?.run !== undefined;
}
