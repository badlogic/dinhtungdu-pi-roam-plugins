// The Library app: every app, board, document, widget and project of this Pi. A press opens one; the button at a row's
// end makes it a tab; with a mouse a row can be dragged onto the tabs.
import { Heading, IconButton } from "@earendil-works/elanor-react";
import {
	AddIcon,
	type AppProps,
	CheckIcon,
	HostedView,
	type RouteShape,
	useMessages,
	useNarrowViewport,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { CommandMenuButton } from "@earendil-works/pi-roam/v1/web/commands";
import { useCallback } from "react";
import { press } from "./drag.ts";
import type { Entry } from "./entries.tsx";
import { AppRows, ProjectRows, SpaceRows } from "./lists.tsx";
import { messages } from "./messages.ts";
import { has, PROJECTS_PIECE, removed } from "./model.ts";
import { askFor, useTabs } from "./state.ts";
import styles from "./tabs.module.css";

/** The whole Library, or its projects alone (the Projects tab). */
export type LibraryRoute = "all" | "projects";

export const libraryRoute: RouteShape<LibraryRoute> = {
	parse: ([first, ...rest]) =>
		first === PROJECTS_PIECE
			? { value: "projects", inner: rest }
			: { value: "all", inner: first ? [first, ...rest] : [] },
	format: (value) => (value === "projects" ? [PROJECTS_PIECE] : []),
};

export function LibraryView({ focus, path, route }: AppProps<LibraryRoute>) {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const place = path.at(-1);
	const target = focus ?? (place === undefined ? null : ({ kind: "workspace", workspace: place.workspace } as const));
	// Switch app can bring a place here: its own view, as it would show anywhere.
	if (target !== null)
		return (
			<HostedView
				onPiece={(piece, how) => (how === "push" ? route.go("all", piece) : route.replace("all", piece))}
				piece={route.inner}
				target={target}
			/>
		);
	const projects = route.value === "projects";
	return (
		<div className={styles.library} data-tung-library={route.value}>
			<header className={styles.libraryHead}>
				<Heading level={1} size={2}>
					{t(projects ? "projects" : "library")}
				</Heading>
				{narrow ? <CommandMenuButton /> : null}
			</header>
			{projects ? null : <AppRows Row={LibraryRow} />}
			{projects ? null : <SpaceRows Row={LibraryRow} />}
			<ProjectRows Row={LibraryRow} />
		</div>
	);
}

function LibraryRow({ entry }: { readonly entry: Entry }) {
	const { t } = useMessages(messages);
	const { tabs, setTabs } = useTabs();
	const mine = has(tabs, entry.tab);
	const icon = useCallback(() => entry.icon, [entry.icon]);
	return (
		<div
			className={styles.libraryRow}
			data-tung-library-row={entry.key}
			onPointerDown={(event) =>
				mine || event.pointerType !== "mouse"
					? undefined
					: press(event, { tab: entry.tab, name: entry.name, from: "list" })
			}
			role="presentation"
		>
			<ValueRow Icon={icon} href={entry.href} label={entry.name} />
			<IconButton
				aria-label={`${t(mine ? "inTabs" : "addToTabs")}: ${entry.name}`}
				aria-pressed={mine}
				density="default"
				hierarchy="tertiary"
				onClick={() => (mine ? setTabs(removed(tabs, entry.tab)) : askFor(entry.tab))}
			>
				{mine ? <CheckIcon /> : <AddIcon />}
			</IconButton>
		</div>
	);
}
