// How the checks stand, as a sign: the same in the message box, over the pane and at each command. A ring is what
// hasn't run, a tick and a cross how it went, a clock a result of files that are no more.
import { CheckIcon, CloseIcon, HistoryIcon, RefreshIcon, StopCircleIcon } from "@earendil-works/pi-roam/v1/web";
import styles from "./checks.module.css";
import type { Result, Standing } from "./contract.ts";

const SIGNS = {
	none: Ring,
	unknown: Ring,
	waiting: Ring,
	stale: HistoryIcon,
	passed: CheckIcon,
	failed: CloseIcon,
	running: RefreshIcon,
	stopped: StopCircleIcon,
} as const;

export function Sign({ of }: { readonly of: Standing | Result["state"] | "stopped" }) {
	const Icon = SIGNS[of];
	return (
		<span aria-hidden="true" className={styles.sign} data-sign={of}>
			<Icon />
		</span>
	);
}

/** Pi has no empty ring: this one is as wide and as thick as its other signs are drawn. */
function Ring() {
	return (
		<svg aria-hidden="true" fill="none" viewBox="0 0 16 16">
			<circle cx="8" cy="8" r="5" stroke="currentColor" strokeWidth="1.3" />
		</svg>
	);
}
