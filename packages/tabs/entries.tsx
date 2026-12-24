// A tab as people see it: its name, its icon and where it leads. Names and icons are the target's own, read live.

import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	Apps,
	AppsIcon,
	ChatBubbleIcon,
	FolderIcon,
	homePath,
	InboxIcon,
	ShapesIcon,
	useKindIcon,
	useLinkHref,
	useLinks,
	useMessages,
	useMessageText,
	useNames,
	useRegistry,
	useTargetNames,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, type ReactNode, useCallback, useMemo } from "react";
import { messages } from "./messages.ts";
import { type BuiltIn, keyOf, letters, PROJECTS_PIECE, type Tab } from "./model.ts";
import { LibraryApp } from "./plugin.ts";
import styles from "./tabs.module.css";

export type Entry = {
	readonly tab: Tab;
	readonly key: string;
	readonly name: string;
	readonly icon: ReactNode;
	readonly href: string;
	/** `gone`: removed, archived, or no longer shared with the person. */
	readonly state: "ready" | "loading" | "gone";
};

const BUILT_IN: Record<BuiltIn, { readonly Icon: ComponentType; readonly path: string }> = {
	chats: { Icon: ChatBubbleIcon, path: homePath([], CodingApp) },
	inbox: { Icon: InboxIcon, path: homePath(["~inbox"], CodingApp) },
	projects: { Icon: FolderIcon, path: homePath([PROJECTS_PIECE], LibraryApp) },
	library: { Icon: ShapesIcon, path: homePath([], LibraryApp) },
};

export function Letters({ name }: { readonly name: string }) {
	return (
		<span aria-hidden="true" className={styles.letters}>
			{letters(name)}
		</span>
	);
}

/** Each of `tabs` as people see it. */
export function useEntries(tabs: readonly Tab[]): readonly Entry[] {
	const { t } = useMessages(messages);
	const text = useMessageText();
	const names = useNames();
	const iconOf = useKindIcon();
	const apps = useRegistry(Apps);
	const based = useLinkHref();
	const links = useLinks();
	const asked = useMemo(
		() => ({
			workspaces: tabs.flatMap((tab) => (tab.kind === "place" ? [tab.workspace] : [])),
			things: tabs.flatMap((tab) => (tab.kind === "thing" ? [tab.thing] : [])),
		}),
		[tabs],
	);
	const targets = useTargetNames(asked);
	const one = useCallback(
		(tab: Tab): Entry => {
			const key = keyOf(tab);
			const missing = (loading: boolean): Entry => ({
				tab,
				key,
				name: t("gone"),
				icon: <AppsIcon />,
				href: "",
				state: loading ? "loading" : "gone",
			});
			switch (tab.kind) {
				case "builtIn": {
					const { Icon, path } = BUILT_IN[tab.name];
					return { tab, key, name: t(tab.name), icon: <Icon />, href: based(path), state: "ready" };
				}
				case "app": {
					const app = apps?.byId.get(tab.app)?.value;
					if (app === undefined) return missing(apps === undefined);
					const { icon: Icon, title } = app;
					return {
						tab,
						key,
						name: text(title),
						icon: <Icon />,
						href: based(homePath([], tab.app)),
						state: "ready",
					};
				}
				case "place": {
					const place = targets.workspaces.get(tab.workspace);
					if (place?.present !== true) return missing(targets.loading);
					const name = names.place(place.kind, place.name);
					const href = links.href({ kind: "workspace", workspace: tab.workspace }, { kind: "default" });
					return { tab, key, name, icon: <Letters name={name} />, href, state: "ready" };
				}
				case "thing": {
					const thing = targets.things.get(tab.thing);
					if (thing === undefined) return missing(targets.loading);
					const Icon = iconOf(thing.kind);
					const href = links.href(
						{ kind: "thing", workspace: thing.workspace, thing: tab.thing },
						{ kind: "default" },
					);
					return { tab, key, name: names.thing(thing.kind, thing.name), icon: <Icon />, href, state: "ready" };
				}
			}
		},
		[apps, based, iconOf, links, names, t, targets, text],
	);
	return useMemo(() => tabs.map(one), [tabs, one]);
}
