// How long a piece was worked on, as long as it is still going to the minute.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import type { Task } from "./contract.ts";
import { messages } from "./messages.ts";
import { workedOn } from "./rules.ts";
import styles from "./work.module.css";

const LOOK_MS = 20_000;

/** Nothing for a piece worked on before this was counted. */
/** `short`: the time alone, where a word beside it says what it is. */
export function Worked({ piece, short = false }: { readonly piece: Task; readonly short?: boolean }) {
	const { t } = useMessages(messages);
	const going = piece.state === "working";
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		if (!going) return;
		const timer = setInterval(() => setNow(Date.now()), LOOK_MS);
		return () => clearInterval(timer);
	}, [going]);
	const ms = workedOn(piece, now);
	if (ms === 0 && !going) return null;
	// The same place says how long ago elsewhere: a piece that is done says that this is no such time.
	const long = t("long", Math.round(ms / 1000));
	return <span className={styles.when}>{going || short ? long : t("took", long)}</span>;
}
