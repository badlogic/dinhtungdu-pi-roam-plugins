// The microphone beside Send, and what stands in its place while there is more to say: the recording's own row (`bar.tsx`)
// over all of the message box's, or, small enough to leave Send alone, what waits from before and the way back to what
// was just discarded.

import { Button, IconButton } from "@earendil-works/elanor-react";
import { CloseIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { Bar } from "./bar.tsx";
import styles from "./dictate.module.css";
import { MicIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { Recording } from "./recorder.ts";
import { clock } from "./wave.tsx";

/** The recordings of this page, by where they are for: they outlive the button, which a page may draw anew. */
const kept = new Map<string, Recording>();
/** The message boxes on the page: words that come once a person went elsewhere have none to go to. */
const boxes = new Map<string, (text: string) => void>();
/** How many buttons on the page show a recording. */
const holders = new WeakMap<Recording, number>();
/** The one that has the microphone, or had it last. */
let live: Recording | undefined;
/** A button drawn anew takes it over within this. */
const HANDED_MS = 1500;
/** How long a word on nothing stands. */
const SAID_MS = 4000;
/** So long a person may think again. */
const UNDO_MS = 8000;
/** Shorter than this nothing was said that anybody would want back. */
const WORTH_S = 1;

const placeOf = ({ workspace, session, conversation }: ComposerButtonProps["where"]) =>
	[session ?? workspace, conversation ?? ""].join("/");
const forget = (recording: Recording) => {
	if (kept.get(recording.place) === recording) kept.delete(recording.place);
};
const NONE = { kind: "over" } as const;
const noChange = () => () => {};

export function Dictate({ where, insert, focus }: ComposerButtonProps) {
	const place = placeOf(where);
	const [recording, setRecording] = useState(() => kept.get(place));
	const [nothing, setNothing] = useState(false);
	const { t } = useMessages(messages);
	const state = useSyncExternalStore(recording?.subscribe ?? noChange, recording?.read ?? (() => NONE));

	const found = useEffectEvent((left: Recording) => {
		if (recording === undefined || recording.read().kind === "over") take(left);
	});
	useEffect(() => {
		let gone = false;
		void Recording.leftAt(place).then((left) => !gone && left !== undefined && found(left));
		return () => {
			gone = true;
		};
	}, [place]);
	const put = useEffectEvent((text: string) => {
		if (text === "") setNothing(true);
		else insert(text);
		write();
	});
	useEffect(() => {
		const box = (text: string) => put(text);
		boxes.set(place, box);
		return () => {
			if (boxes.get(place) === box) boxes.delete(place);
		};
	}, [place]);
	// Gone from the page for good, the microphone goes off; what was said is found again by the next one here.
	useEffect(() => {
		if (recording === undefined) return;
		holders.set(recording, (holders.get(recording) ?? 0) + 1);
		return () => {
			const left = (holders.get(recording) ?? 1) - 1;
			holders.set(recording, left);
			setTimeout(() => {
				if (holders.get(recording) !== 0) return;
				void recording.leave();
				if (recording.read().kind === "over") forget(recording);
			}, HANDED_MS);
		};
	}, [recording]);
	useEffect(() => {
		if (!nothing) return;
		const timer = setTimeout(() => setNothing(false), SAID_MS);
		return () => clearTimeout(timer);
	}, [nothing]);

	const take = (next: Recording) => {
		kept.set(place, next);
		setRecording(next);
	};
	/** Back to the text; on a phone that would raise the keyboard, over what was just written. */
	const write = () => {
		if (!matchMedia("(pointer: coarse)").matches) focus();
	};
	const start = () => {
		// What was discarded here, or went wrong, is over with the next.
		recording?.drop();
		// Begun somewhere else in Pi: that one waits there.
		void live?.leave();
		const next = new Recording(place);
		live = next;
		setNothing(false);
		take(next);
		void next.start();
	};
	const discard = () => {
		if (recording === undefined) return;
		if (recording.seconds < WORTH_S) recording.drop();
		else {
			void recording.discard();
			setTimeout(() => {
				// Taken back meanwhile, it stays; discarded once more, it goes a little sooner.
				if (recording.read().kind === "discarded") recording.drop();
				if (recording.read().kind === "over") forget(recording);
			}, UNDO_MS);
		}
		write();
	};
	const use = async () => {
		if (recording === undefined) return;
		const text = await recording.finish();
		if (text === undefined) return;
		const box = boxes.get(place);
		// Written down for a message box that isn't there any more: it waits for the person to come back.
		if (box === undefined) return recording.keep();
		box(text);
		recording.drop();
		forget(recording);
	};

	if (recording !== undefined && state.kind === "left")
		return (
			<span className={styles.left} data-tung-dictating="left">
				<Button
					className={styles.add}
					data-tung-dictation="use"
					density="compact"
					hierarchy="secondary"
					onClick={() => void use()}
				>
					<span className={styles.offer}>
						<span className={styles.before}>{t("left")}</span>
						<time>{clock(state.seconds)}</time>
						{t("add")}
					</span>
				</Button>
				<IconButton
					aria-label={t("discard")}
					data-tung-dictation="discard"
					density="default"
					hierarchy="tertiary"
					onClick={discard}
					title={t("discard")}
				>
					<CloseIcon />
				</IconButton>
			</span>
		);
	if (recording !== undefined && state.kind !== "over" && state.kind !== "discarded")
		return (
			<Bar close={() => void recording.leave()} discard={discard} recording={recording} start={start} use={use} />
		);
	return (
		<>
			{state.kind === "discarded" ? (
				<span className={styles.said}>
					<output className={styles.before}>{t("discarded")}</output>
					<Button
						data-tung-dictation="undo"
						density="compact"
						hierarchy="tertiary"
						onClick={() => recording?.keep()}
					>
						{t("undo")}
					</Button>
				</span>
			) : nothing ? (
				<output className={styles.said}>{t("nothing")}</output>
			) : null}
			<IconButton
				aria-label={t("dictate")}
				className={styles.mic}
				data-tung-dictate=""
				density="default"
				hierarchy="tertiary"
				onClick={start}
				title={t("dictate")}
			>
				<MicIcon />
			</IconButton>
		</>
	);
}
