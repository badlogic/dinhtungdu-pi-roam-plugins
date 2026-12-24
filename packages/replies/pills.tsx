// The replies above the message box: a press sends one as the pill says it, a hold writes it into the box to
// edit, and so does a mouse's press on the arrow, a pencil while the mouse is on it.
import { Chip } from "@earendil-works/elanor-react";
import { type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	type Access,
	ArrowUpwardIcon,
	EditIcon,
	ErrorLine,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type MouseEvent, type TouchEvent, useEffect, useRef, useState } from "react";
import { focusAboveKeyboard } from "./above-keyboard.ts";
import { Replies, type Suggested } from "./contract.ts";
import { KeyMark } from "./mark.tsx";
import { messages } from "./messages.ts";
import styles from "./pills.module.css";

type Writes = Pick<ComposerButtonProps, "insert" | "focus">;

export function ReplyPills({ where, insert, focus }: ComposerButtonProps) {
	const { session, conversation } = where;
	// A new session's composer: nothing was answered yet.
	if (session === undefined || conversation === undefined) return null;
	return <Suggestions conversation={conversation} focus={focus} insert={insert} session={session} />;
}

const READ = ["suggested"] as const;
const NO_READ = [] as const;

function Suggestions({
	session,
	conversation,
	...writes
}: Writes & { readonly session: SessionId; readonly conversation: ConversationKey }) {
	const hold = useHeld(Replies, { session, conversation }, READ);
	// The composer's own hold of the conversation, for its Send.
	const feed = useHeld(AgentConversation, { session, conversation }, NO_READ);
	const suggested = hold.kind === "ready" ? hold.held.data.suggested : null;
	const send = feed.kind === "ready" ? feed.held.can.send : undefined;
	if (!suggested || send === undefined) return null;
	return <Pills conversation={conversation} key={suggested.answer} send={send} suggested={suggested} {...writes} />;
}

function Pills({
	conversation,
	suggested,
	send,
	insert,
	focus,
}: Writes & {
	readonly conversation: ConversationKey;
	readonly suggested: Suggested;
	readonly send: Access<typeof AgentConversation, "send">;
}) {
	const { replies, key: words } = suggested;
	const { t } = useMessages(messages);
	const action = useAction(send);
	const [sent, setSent] = useState(false);
	const row = useRef<HTMLDivElement>(null);
	if (sent) return null;
	const focusByTouch = () => {
		if (row.current !== null) focusAboveKeyboard(row.current);
	};
	const submit = async (reply: string) => {
		const done = await action.run((ctx) =>
			send.submit({ parts: [reply], whenBusy: "steer", requestId: uuidv7() }, ctx),
		);
		if (done.kind === "done") setSent(true);
	};
	const mark = words === null ? null : <KeyMark conversation={conversation} words={words} />;
	if (replies.length === 0) return mark;
	return (
		<div className={styles.replies} data-tung-replies="" ref={row}>
			{mark}
			<ErrorLine text={action.error} />
			<fieldset
				aria-label={t("suggested")}
				className={styles.pills}
				disabled={action.pending}
				// A mouse's wheel turns only up and down.
				onWheel={(event) => {
					if (event.deltaX === 0) event.currentTarget.scrollLeft += event.deltaY;
				}}
			>
				<NextArrow label={t("next")} />
				{replies.map((reply) => (
					<Pill
						focus={focus}
						focusByTouch={focusByTouch}
						key={reply}
						reply={reply}
						send={() => submit(reply)}
						write={() => insert(reply)}
					/>
				))}
			</fieldset>
		</div>
	);
}

/**
 * An arrow as a felt pen draws it, at what comes after it: the best next step. In the row, so it covers nothing, and
 * before the pill, so a long one never pushes it off a phone.
 */
function NextArrow({ label }: { readonly label: string }) {
	return (
		<svg aria-label={label} className={styles.next} data-tung-next="" role="img" viewBox="0 0.5 52 24">
			<path d="M1.6 3.7Q24.5 -1.5 50 12.5" pathLength={1} />
			<path d="M45.6 1.9Q46.8 7.3 50 12.5Q43.5 11 37.2 12.8" pathLength={1} />
		</svg>
	);
}

function Pill({
	reply,
	send,
	write,
	focus,
	focusByTouch,
}: {
	readonly reply: string;
	readonly send: () => void;
	/** Writes the reply into the box, which leaves the focus where it is. */
	readonly write: () => void;
	readonly focus: () => void;
	/** As `focus`, and the box stands above the on-screen keyboard. */
	readonly focusByTouch: () => void;
}) {
	const { t } = useMessages(messages);
	// Only a mouse: a finger has no hover to show the pencil first, so its tap on the arrow sends.
	const [onArrow, setOnArrow] = useState(false);
	const edit = () => {
		write();
		focus();
	};
	const { held, ...hold } = useHold({
		press: onArrow ? edit : send,
		hold: write,
		letGo: focus,
		liftOff: focusByTouch,
	});
	return (
		<Chip.Root
			className={styles.pill}
			data-held={held ? "" : undefined}
			data-tung-reply=""
			render={<button title={t("hint")} type="button" {...hold} />}
			variant="soft"
		>
			<span
				className={styles.arrow}
				data-tung-reply-arrow={onArrow ? "edit" : "send"}
				onPointerEnter={(event) => setOnArrow(event.pointerType === "mouse")}
				onPointerLeave={() => setOnArrow(false)}
				title={onArrow ? t("edit") : undefined}
			>
				{onArrow ? <EditIcon /> : <ArrowUpwardIcon />}
			</span>
			<Chip.Label>{reply}</Chip.Label>
		</Chip.Root>
	);
}

/** How long a press rests on a pill before it is a hold, and how far a finger may stray: farther is a scroll. */
const HOLD_MS = 400;
const STRAY = 10;

/**
 * A button's presses, a mouse's or a finger's: `press` for a short one (a key's too); `hold` as soon as one rested long
 * enough, `letGo` as that mouse press lifts and `liftOff` as that finger does. The box takes the focus only then: iOS raises the keyboard only for a focus made
 * while a touch ends.
 */
function useHold(on: {
	readonly press: () => void;
	readonly hold: () => void;
	readonly letGo: () => void;
	readonly liftOff: () => void;
}) {
	const [held, setHeld] = useState(false);
	// Read as they happen, not as last drawn: a release can come before the hold is drawn.
	const latest = useRef(on);
	latest.current = on;
	const isHeld = useRef(false);
	const from = useRef<{ readonly x: number; readonly y: number }>(undefined);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	/** A mouse's hold ended on the button: the click that follows it is no press. */
	const heldClick = useRef(false);
	useEffect(() => () => clearTimeout(timer.current), []);
	const start = () => {
		clearTimeout(timer.current);
		heldClick.current = false;
		timer.current = setTimeout(() => {
			isHeld.current = true;
			setHeld(true);
			navigator.vibrate?.(10);
			latest.current.hold();
		}, HOLD_MS);
	};
	/** Ends the press; whether it was a hold. */
	const end = (): boolean => {
		clearTimeout(timer.current);
		const was = isHeld.current;
		isHeld.current = false;
		setHeld(false);
		return was;
	};
	return {
		held,
		onClick: () => {
			if (heldClick.current) heldClick.current = false;
			else latest.current.press();
		},
		onMouseDown: (event: MouseEvent) => {
			if (event.button === 0) start();
		},
		onMouseUp: () => {
			heldClick.current = end();
			if (heldClick.current) latest.current.letGo();
		},
		onMouseLeave: () => {
			if (end()) latest.current.letGo();
		},
		// A phone's own long press (a menu, a selection) would take the touch away.
		onContextMenu: (event: MouseEvent) => {
			if (from.current !== undefined) event.preventDefault();
		},
		onTouchStart: (event: TouchEvent) => {
			end();
			const touch = event.touches[0];
			if (touch === undefined || event.touches.length > 1) return;
			from.current = { x: touch.clientX, y: touch.clientY };
			start();
		},
		onTouchMove: (event: TouchEvent) => {
			const touch = event.touches[0];
			const at = from.current;
			if (touch === undefined || at === undefined || isHeld.current) return;
			if (Math.hypot(touch.clientX - at.x, touch.clientY - at.y) > STRAY) end();
		},
		onTouchEnd: (event: TouchEvent) => {
			// No click after a hold: that would send.
			if (end()) {
				event.preventDefault();
				latest.current.liftOff();
			}
			from.current = undefined;
		},
		onTouchCancel: () => {
			end();
			from.current = undefined;
		},
	};
}
