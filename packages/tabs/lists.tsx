// The rows of what can be a tab, shared by the Library and the customize panel: the Pi's own lists drawn with its own
// rows. `Row` is what differs: the Library opens a row, the panel picks it.
import { Button } from "@earendil-works/elanor-react";
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	Apps,
	ErrorLine,
	type PagedHold,
	RowHeading,
	RowList,
	RowNote,
	useAction,
	useMessages,
	useRegistry,
	useSelection,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, useMemo } from "react";
import { type Entry, useEntries } from "./entries.tsx";
import { messages } from "./messages.ts";
import { AllProjects, AllSpaces, CHATS, INBOX, LIBRARY, PROJECTS, type Tab } from "./model.ts";
import { LibraryApp } from "./plugin.ts";

export type RowType = ComponentType<{ readonly entry: Entry }>;

function Rows({ tabs, Row }: { readonly tabs: readonly Tab[]; readonly Row: RowType }) {
	const entries = useEntries(tabs);
	return (
		<RowList>
			{entries.map((entry) => (entry.state === "ready" ? <Row entry={entry} key={entry.key} /> : null))}
		</RowList>
	);
}

/** Every app of this Pi but the ones the built-in tabs open. */
export function AppRows({ Row }: { readonly Row: RowType }) {
	const { t } = useMessages(messages);
	const apps = useRegistry(Apps);
	const tabs = useMemo(
		() =>
			[...(apps?.byId.values() ?? [])]
				.filter(({ value }) => value.listed && value.id !== CodingApp && value.id !== LibraryApp)
				.map(({ value }): Tab => ({ kind: "app", app: value.id })),
		[apps],
	);
	if (tabs.length === 0) return null;
	return (
		<section>
			<RowHeading>{t("apps")}</RowHeading>
			<Rows Row={Row} tabs={tabs} />
		</section>
	);
}

/** The projects, the latest first. */
export function ProjectRows({ Row }: { readonly Row: RowType }) {
	const found = useSelection(AllProjects, { workspace: PI_WORKSPACE });
	const rows = found.kind === "ready" ? found.rows : undefined;
	const tabs = useMemo(() => rows?.map((row): Tab => ({ kind: "place", workspace: row.row })), [rows]);
	return tabs === undefined ? null : <Targets found={found} list="projects" none="noProjects" Row={Row} tabs={tabs} />;
}

/** The boards, documents and widgets, the latest first; nothing but for the Pi's owners (`AllSpaces`). */
export function SpaceRows({ Row }: { readonly Row: RowType }) {
	const found = useSelection(AllSpaces, { workspace: PI_WORKSPACE });
	const rows = found.kind === "ready" ? found.rows : undefined;
	const tabs = useMemo(
		() => rows?.map((row): Tab => ({ kind: "thing", workspace: row.parent, thing: row.row })),
		[rows],
	);
	return tabs === undefined ? null : <Targets found={found} list="spaces" none="noSpaces" Row={Row} tabs={tabs} />;
}

function Targets({
	found,
	list,
	none,
	tabs,
	Row,
}: {
	readonly found: PagedHold<unknown>;
	readonly list: "projects" | "spaces";
	readonly none: "noProjects" | "noSpaces";
	readonly tabs: readonly Tab[];
	readonly Row: RowType;
}) {
	const { t } = useMessages(messages);
	const action = useAction();
	return (
		<section>
			<RowHeading>{t(list)}</RowHeading>
			{tabs.length === 0 ? <RowNote>{t(none)}</RowNote> : <Rows Row={Row} tabs={tabs} />}
			{found.kind === "ready" && found.moreAfter ? (
				<Button hierarchy="tertiary" onClick={() => action.run((ctx) => found.more(ctx))} pending={action.pending}>
					{t("more")}
				</Button>
			) : null}
			<ErrorLine text={action.error} />
		</section>
	);
}

const BUILT_IN_TABS = [CHATS, INBOX, PROJECTS, LIBRARY];

export function BuiltInRows({ Row }: { readonly Row: RowType }) {
	const { t } = useMessages(messages);
	return (
		<section>
			<RowHeading>{t("builtIn")}</RowHeading>
			<Rows Row={Row} tabs={BUILT_IN_TABS} />
		</section>
	);
}
