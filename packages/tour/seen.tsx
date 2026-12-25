// Whether the pane is on the screen. Pi keeps it on the page, undrawn, while another view is in front of it, and what it
// would read of the change then nobody sees.
import { useEffect, useRef, useState } from "react";
import styles from "./tour.module.css";

/** Takes no room; tells `onSeen` whether it is drawn within sight, as is what stands beside it. */
export function Eye({ onSeen }: { readonly onSeen: (seen: boolean) => void }) {
	const at = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		const element = at.current;
		if (element === null) return;
		const observer = new IntersectionObserver((entries) => onSeen(entries.at(-1)?.isIntersecting === true));
		observer.observe(element);
		return () => observer.disconnect();
	}, [onSeen]);
	return <span aria-hidden="true" className={styles.eye} ref={at} />;
}

/** `value`, or while it isn't `seen` what it was when it last was. */
export function useWhileSeen<T>(value: T, seen: boolean): T {
	const [last, setLast] = useState(value);
	if (seen && last !== value) setLast(value);
	return seen ? value : last;
}
