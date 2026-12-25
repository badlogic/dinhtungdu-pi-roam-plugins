// How the checks stand, as a sign: the same in the message box, over the pane and at each command.
import { CheckIcon, CloseIcon, HistoryIcon, RefreshIcon } from "@earendil-works/pi-roam/v1/web";
import styles from "./checks.module.css";
import type { Result, Standing } from "./contract.ts";

const SIGNS = {
	none: HistoryIcon,
	unknown: HistoryIcon,
	waiting: HistoryIcon,
	stale: HistoryIcon,
	passed: CheckIcon,
	failed: CloseIcon,
	running: RefreshIcon,
} as const;

export function Sign({ of }: { readonly of: Standing | Result["state"] }) {
	const Icon = SIGNS[of];
	return (
		<span aria-hidden="true" className={styles.sign} data-sign={of}>
			<Icon />
		</span>
	);
}
