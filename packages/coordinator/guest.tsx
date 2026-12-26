// A thread for someone who has only it: the thread alone, the whole screen. No chat, no overview, and nothing about the
// rest. The coordinated workspace's own address is Roam's to refuse them: a thread's link is its session's own.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { NotAvailable } from "@earendil-works/pi-roam/v1/web";
import { SessionFrame } from "@earendil-works/pi-roam/v1/web/coding";
import styles from "./app.module.css";

/** What a guest sees: the thread `session` the address names. */
export function GuestScreen({ session }: { readonly session: SessionId | undefined }) {
	if (session === undefined) return <NotAvailable />;
	return (
		<div className={styles.guest} data-coordinator-guest={session}>
			<SessionFrame session={session} />
		</div>
	);
}
