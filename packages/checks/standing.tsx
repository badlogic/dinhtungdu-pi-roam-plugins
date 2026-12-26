// How it stands, as a sign: the same in the message box, over the pane, at each point and each command. A ring is what
// hasn't been tried, one with a bar what couldn't be, a tick and a cross how it went, a clock a result of files that are no more.
import { CheckIcon, CloseIcon, HistoryIcon, RefreshIcon, StopCircleIcon } from "@earendil-works/pi-roam/v1/web";
import styles from "./checks.module.css";
import type { PointStanding, Result, Standing } from "./contract.ts";

const SIGNS = {
	none: Ring,
	unknown: Ring,
	waiting: Ring,
	untried: Ring,
	unchecked: Barred,
	stale: HistoryIcon,
	passed: CheckIcon,
	proven: CheckIcon,
	failed: CloseIcon,
	running: RefreshIcon,
	stopped: StopCircleIcon,
} as const;

export function Sign({ of }: { readonly of: Standing | PointStanding | Result["state"] | "stopped" }) {
	const Icon = SIGNS[of];
	return (
		<span aria-hidden="true" className={styles.sign} data-sign={of}>
			<Icon />
		</span>
	);
}

/** Pi has no empty ring: this one is as wide and as thick as its other signs are drawn. */
function Ring({ bar = false }: { readonly bar?: boolean }) {
	return (
		<svg aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" viewBox="0 0 16 16">
			<circle cx="8" cy="8" r="5" />
			{bar ? <path d="M5.75 8h4.5" /> : null}
		</svg>
	);
}

function Barred() {
	return <Ring bar />;
}
