// The sidebar's foot: Settings by name, the Inbox and the sidebar's own switch. Home is the first of the apps above.
// With the sidebar hidden, the slim column left of it keeps its sessions as their creatures, so going from one to
// another never needs the sidebar back.
import { IconButton, Sidebar, Tooltip } from "@earendil-works/elanor-react";
import { DockToRightIcon, InboxIcon, SettingsIcon, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { RailFootModel } from "@earendil-works/pi-roam/v1/web/coding";
import { moodOf } from "./awake.ts";
import { CreatureTile } from "./creature.tsx";
import styles from "./foot.module.css";
import { useListedSessions } from "./listed.ts";
import { messages } from "./messages.ts";
import { useShownSession } from "./shown.ts";
import { IN_CODING } from "./whereabouts.ts";

export function StudioFoot({ model }: { readonly model: RailFootModel }) {
	const { t } = useMessages(messages);
	const { frame, settings, inbox } = model;
	const collapsed = frame.kind === "sidebar" && frame.collapsed;
	return (
		<div className={styles.foot} data-coding-rail-foot="" data-collapsed={collapsed ? "" : undefined}>
			{collapsed ? <Sessions /> : null}
			{settings === undefined ? null : (
				<button
					aria-label={t("settings")}
					aria-pressed={settings.pressed}
					className={styles.settings}
					data-coding-pi-settings={settings.pressed ? "on" : "off"}
					onClick={settings.toggle}
					title={collapsed ? t("settings") : undefined}
					type="button"
				>
					<SettingsIcon />
					{collapsed ? null : <span>{t("settings")}</span>}
				</button>
			)}
			{inbox === undefined ? null : (
				<IconButton
					aria-label={inbox.label}
					aria-pressed={inbox.pressed}
					className={styles.icon}
					data-coding-inbox-entry=""
					hierarchy="tertiary"
					onClick={inbox.toggle}
					title={inbox.tip}
				>
					<span className={styles.inbox}>
						<InboxIcon />
						{inbox.waiting ? <span aria-hidden="true" className={styles.dot} data-coding-inbox-badge="" /> : null}
					</span>
				</IconButton>
			)}
			{frame.kind === "sidebar" ? (
				<Sidebar.Trigger
					aria-expanded={!collapsed}
					aria-label={t(collapsed ? "expand" : "collapse")}
					// biome-ignore lint/a11y/useValidAriaValues: Elanor's default toggle state is left out; `aria-expanded` says it.
					aria-pressed={undefined}
					className={styles.icon}
					data-coding-rail-collapse=""
					title={t(collapsed ? "expand" : "collapse")}
				>
					<DockToRightIcon aria-hidden="true" />
				</Sidebar.Trigger>
			) : null}
		</div>
	);
}

/**
 * The sidebar's sessions without their names: the same ones, in the same order. The name is a hover away.
 */
function Sessions() {
	const { t } = useMessages(messages);
	const links = useLinks();
	const here = useShownSession();
	const listed = useListedSessions();
	return (
		<nav aria-label={t("rail")} className={styles.sessions} data-studio-slim="">
			{listed.map((row) => (
				<Tooltip.Root key={row.workspace}>
					<Tooltip.Trigger
						render={
							<a
								aria-current={row.workspace === here ? "page" : undefined}
								aria-label={row.name}
								className={styles.session}
								data-studio-slim-session={row.workspace}
								href={links.href({ kind: "workspace", workspace: row.workspace }, IN_CODING)}
							>
								<CreatureTile
									id={row.workspace}
									mood={row.presence.kind === "present" ? moodOf(row.presence) : "asleep"}
								/>
							</a>
						}
					/>
					<Tooltip.Portal>
						<Tooltip.Positioner side="inline-end">
							<Tooltip.Popup>{row.name}</Tooltip.Popup>
						</Tooltip.Positioner>
					</Tooltip.Portal>
				</Tooltip.Root>
			))}
		</nav>
	);
}
