// How many lines came and went.
import styles from "./tour.module.css";

export function Counts({ additions, deletions }: { readonly additions: number; readonly deletions: number }) {
	return (
		<span className={styles.counts}>
			{additions > 0 ? <span className={styles.added}>{`+${additions}`}</span> : null}
			{deletions > 0 ? <span className={styles.removed}>{`−${deletions}`}</span> : null}
		</span>
	);
}
