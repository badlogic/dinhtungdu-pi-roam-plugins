// What the microphone hears, as bars that come in at the end and go along, and for how long it has heard.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef } from "react";
import styles from "./dictate.module.css";
import { messages } from "./messages.ts";
import type { Recording } from "./recorder.ts";

const BAR = 2;
const STEP = 5;
/** A bar so often. */
const EVERY_MS = 70;

export const clock = (seconds: number) =>
	`${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function Wave({ recording }: { readonly recording: Recording }) {
	const { t } = useMessages(messages);
	const canvas = useRef<HTMLCanvasElement>(null);
	const time = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		const levels: number[] = [];
		let last = 0;
		let frame = requestAnimationFrame(function draw(at) {
			frame = requestAnimationFrame(draw);
			if (at - last < EVERY_MS) return;
			last = at;
			if (time.current !== null) time.current.textContent = clock(recording.seconds);
			const on = canvas.current;
			const pen = on?.getContext("2d");
			if (on === null || pen === null || pen === undefined) return;
			const { clientWidth: wide, clientHeight: high } = on;
			levels.push(recording.level);
			if (levels.length > wide / STEP) levels.shift();
			const sharp = devicePixelRatio;
			on.width = wide * sharp;
			on.height = high * sharp;
			pen.scale(sharp, sharp);
			pen.fillStyle = getComputedStyle(on).color;
			for (let n = 0; n * STEP < wide; n++) {
				const level = levels[levels.length - 1 - n];
				const tall = Math.max(BAR, (level ?? 0) * high);
				// Not heard yet: a line of dots.
				pen.globalAlpha = level === undefined ? 0.25 : 1;
				pen.beginPath();
				pen.roundRect(wide - BAR - n * STEP, (high - tall) / 2, BAR, tall, BAR / 2);
				pen.fill();
			}
		});
		return () => cancelAnimationFrame(frame);
	}, [recording]);
	return (
		<>
			<canvas aria-label={t("recording")} className={styles.wave} ref={canvas} role="img" />
			<span className={styles.time} ref={time}>
				0:00
			</span>
		</>
	);
}
