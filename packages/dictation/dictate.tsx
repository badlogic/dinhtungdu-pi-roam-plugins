// The microphone beside Send. Pressed, the row it stands in becomes the recording: how loud it is and how long, a way to
// drop it at one end and, where Send was, the press that puts the words into the message.

import { IconButton } from "@earendil-works/elanor-react";
import { CheckIcon, CloseIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import styles from "./dictate.module.css";
import { MicIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { Recording } from "./recorder.ts";
import { clock, Wave } from "./wave.tsx";

/** The recordings of this page, by where they are for: they outlive the button, which a page may draw anew. */
const kept = new Map<string, Recording>();
/** The one that has the microphone, or had it last. */
let live: Recording | undefined;
/** A button drawn anew takes it over within this. */
const HANDED_MS = 1500;
/** How long a word on something that went wrong, or on nothing, stands. */
const SAID_MS = 4000;

const placeOf = ({ workspace, session, conversation }: ComposerButtonProps["where"]) =>
	[session ?? workspace, conversation ?? ""].join("/");

export function Dictate({ where, insert, focus }: ComposerButtonProps) {
	const place = placeOf(where);
	const [recording, setRecording] = useState(() => kept.get(place));
	const [nothing, setNothing] = useState(false);
	const { t } = useMessages(messages);

	const found = useEffectEvent((left: Recording) => {
		if (recording === undefined) take(left);
	});
	useEffect(() => {
		let gone = false;
		void Recording.leftAt(place).then((left) => !gone && left !== undefined && found(left));
		return () => {
			gone = true;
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
				// By now another may stand in its place.
				if (recording.read().kind === "over" && kept.get(recording.place) === recording)
					kept.delete(recording.place);
			}, HANDED_MS);
		};
	}, [recording]);
	useEffect(() => {
		if (!nothing) return;
		const timer = setTimeout(() => setNothing(false), SAID_MS);
		return () => clearTimeout(timer);
	}, [nothing]);

	const take = (next: Recording | undefined) => {
		if (next === undefined) kept.delete(place);
		else kept.set(place, next);
		setRecording(next);
	};
	const start = () => {
		// Begun somewhere else in Pi: that one waits there.
		void live?.leave();
		const next = new Recording(place);
		live = next;
		setNothing(false);
		take(next);
		void next.start();
	};
	const drop = () => {
		recording?.drop();
		take(undefined);
	};
	const use = async () => {
		if (recording === undefined) return;
		const text = await recording.finish();
		if (text === undefined || kept.get(place) !== recording) return;
		if (text === "") setNothing(true);
		else insert(text);
		drop();
		// On a phone the focus would raise the keyboard, over what was just written.
		if (!matchMedia("(pointer: coarse)").matches) focus();
	};

	if (recording !== undefined) return <Bar drop={drop} recording={recording} start={start} use={() => void use()} />;
	return (
		<>
			{nothing ? <output className={styles.nothing}>{t("nothing")}</output> : null}
			<IconButton
				aria-label={t("dictate")}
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

/** How many buttons on the page show a recording. */
const holders = new WeakMap<Recording, number>();

function Bar({
	recording,
	drop,
	use,
	start,
}: {
	readonly recording: Recording;
	readonly drop: () => void;
	readonly use: () => void;
	readonly start: () => void;
}) {
	const { t } = useMessages(messages);
	const state = useSyncExternalStore(recording.subscribe, recording.read);
	const done = useRef<HTMLButtonElement>(null);
	const { kind } = state;
	// Enter ends it, wherever there is an Enter; a phone's keyboard stays as it is.
	useEffect(() => {
		if (kind === "recording" && matchMedia("(pointer: fine)").matches) done.current?.focus();
	}, [kind]);
	const words = (() => {
		if (state.kind === "recording") return state.quiet ? t("quiet") : undefined;
		if (state.kind === "left") return t("left", clock(state.seconds));
		if (state.kind === "failed") return t(state.why);
		return state.kind === "over" ? undefined : t(state.kind);
	})();
	const lost = state.kind === "failed" && state.why !== "broken" && state.why !== "setup";
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: keeps Escape, which stops a working agent, from the field around it.
		<div
			className={styles.bar}
			data-tung-dictating={kind}
			onKeyDown={(event) => event.key === "Escape" && event.stopPropagation()}
		>
			<IconButton
				aria-label={t("discard")}
				data-tung-dictation="discard"
				density="default"
				hierarchy="tertiary"
				onClick={drop}
				title={t("discard")}
			>
				<CloseIcon />
			</IconButton>
			{words === undefined ? (
				<Wave recording={recording} />
			) : (
				<output className={styles.words} data-busy={kind === "writing" ? "" : undefined}>
					{words}
				</output>
			)}
			<IconButton
				aria-label={kind === "failed" ? t("again") : t("use")}
				className={styles.use}
				data-tung-dictation="use"
				density="default"
				disabled={kind === "asking" || kind === "writing"}
				hierarchy="primary"
				onClick={lost ? start : use}
				ref={done}
				title={kind === "failed" ? t("again") : t("use")}
			>
				{kind === "failed" ? <MicIcon /> : <CheckIcon />}
			</IconButton>
		</div>
	);
}
