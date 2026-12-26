// One quiet line in a conversation, for a plugin that draws its own message there: what it is and the time, unfolded by a
// press to the whole of it, without the bubble Pi has around a message. It looks the same with Studio and without it;
// how quiet it is beside others is Studio's to say, by the marks in its README ("For other plugins"). It knows no plugin.
import { ExpandMoreIcon } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { bringInSight } from "./in-sight.ts";
import styles from "./quiet-line.module.css";

/** The lines unfolded: they stay so while the page is open, also once their conversation is left and back. */
const unfolded = new Set<string>();

export function QuietLine({
	icon,
	words,
	after,
	id: known,
	mark,
	children,
}: {
	readonly icon: ReactNode;
	/** What it is, cut where there is no room for it. */
	readonly words: string;
	/** The time, and what else is always there to read. */
	readonly after: ReactNode;
	/** What it is known by in the whole of Pi; none while it waits to be sent. */
	readonly id: string | undefined;
	/** Marks on the line, the plugin's own and Studio's. */
	readonly mark?: Readonly<Record<`data-${string}`, string | undefined>>;
	/** The whole of it. */
	readonly children: ReactNode;
}) {
	const id = useId();
	const [open, setOpen] = useState(known !== undefined && unfolded.has(known));
	const line = useRef<HTMLDivElement>(null);
	const pressed = useRef(false);
	useLayoutEffect(() => {
		if (open && pressed.current && line.current !== null) bringInSight(line.current);
	}, [open]);
	const press = () => {
		pressed.current = true;
		if (known !== undefined) unfolded[open ? "delete" : "add"](known);
		setOpen(!open);
	};
	return (
		<div className={styles.line} data-quiet-line="" ref={line} {...mark}>
			<div className={styles.head}>
				<button
					aria-controls={open ? id : undefined}
					aria-expanded={open}
					className={styles.press}
					onClick={press}
					type="button"
				>
					{icon}
					<span className={styles.words}>{words}</span>
					<span className={styles.after}>
						{" · "}
						{after}
					</span>
					<ExpandMoreIcon />
				</button>
			</div>
			{open ? (
				<div className={styles.told} id={id}>
					{children}
				</div>
			) : null}
		</div>
	);
}
