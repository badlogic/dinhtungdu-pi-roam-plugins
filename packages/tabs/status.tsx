// What the person's agents are doing, in the title bar of every page while any works or waits: a press lists those
// sessions with Pi's own marks.
import { Button } from "@earendil-works/elanor-react";
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import {
	ChoiceRow,
	Popover,
	RowList,
	useLinks,
	useMessages,
	usePopup,
	useSelection,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem } from "@earendil-works/pi-roam/v1/web/chrome";
import { markOf, reasonOf, SessionMark } from "@earendil-works/pi-roam/v1/web/sessions";
import { messages } from "./messages.ts";
import { BusySessions } from "./model.ts";
import { tabsPlugin } from "./plugin.ts";
import styles from "./tabs.module.css";

const SCREEN = tabsPlugin.id("status");

export function Status() {
	const { t } = useMessages(messages);
	const links = useLinks();
	const popup = usePopup();
	const busy = useSelection(BusySessions, { workspace: PI_WORKSPACE, screen: SCREEN });
	const rows = busy.kind === "ready" ? busy.rows : [];
	if (rows.length === 0) return null;
	const waiting = rows.filter((row) => row.attention === "needs-you").length;
	const working = rows.length - waiting;
	const label = t("status", working, waiting);
	return (
		<TitleBarItem id={SCREEN}>
			<Popover.Root popup={popup}>
				<Popover.Trigger
					render={
						<Button aria-label={`${t("agents")}: ${label}`} className={styles.status} hierarchy="tertiary" />
					}
				>
					<span aria-hidden="true" className={styles.dot} data-waiting={waiting > 0 ? "" : undefined} />
					<span className={styles.statusText}>{label}</span>
					<span aria-hidden="true" className={styles.statusCount}>
						{rows.length}
					</span>
				</Popover.Trigger>
				<Popover.Portal>
					<Popover.Positioner align="end" side="bottom">
						<Popover.Popup aria-label={t("agents")} className={styles.statusList}>
							{/* biome-ignore lint/a11y/noStaticElementInteractions: the rows are the links; following one closes the list. */}
							{/* biome-ignore lint/a11y/useKeyWithClickEvents: Enter on a link clicks it. */}
							<div onClick={() => popup.onOpenChange(false)}>
								<RowList>
									{rows.map((row) => (
										<ChoiceRow
											end={<SessionMark reason={reasonOf(row)} status={markOf(row)} />}
											href={links.href({ kind: "workspace", workspace: row.row })}
											Icon={undefined}
											key={row.row}
											name={row.name}
											{...(row.attention === "needs-you" ? { description: t("waits") } : {})}
										/>
									))}
								</RowList>
							</div>
						</Popover.Popup>
					</Popover.Positioner>
				</Popover.Portal>
			</Popover.Root>
		</TitleBarItem>
	);
}
