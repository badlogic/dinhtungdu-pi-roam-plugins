// How long a piece at work has been worked on, to the minute.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { messages } from "./messages.ts";
import { workedOn } from "./rules.ts";
import type { Task } from "./shapes.ts";
import styles from "./work.module.css";

const LOOK_MS = 20_000;

export function Worked({ piece }: { readonly piece: Task }) {
	const { t } = useMessages(messages);
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), LOOK_MS);
		return () => clearInterval(timer);
	}, []);
	return <span className={styles.when}>{t("long", Math.round(workedOn(piece, now) / 1000))}</span>;
}
