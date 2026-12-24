// Tutor stays out of the coding app: its workspace, and all below it, isn't listed in the sidebar. The sidebar has no
// setting for that, but draws a kind's rows with the icon the kind's plugin gives; this one marks its row, and the style
// (`railHidden`) takes the marked item out.
import type { CodingRailRow } from "@earendil-works/pi-roam/v1/web/coding";
import { TutorSpace } from "./contract.ts";
import styles from "./tutor.module.css";

function HiddenRow() {
	return <span className={styles.railHidden} />;
}

export const TUTOR_RAIL_ROW: CodingRailRow = { kind: TutorSpace.name, icon: HiddenRow };
