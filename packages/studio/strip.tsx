// A session on a phone. Its name is the bar's title, and a press on it has what can be done with the session (`acts.tsx`)
// and lists what is in it: the views open, and what can be opened. Tabs show only once there is more than the conversation to go between.
import { IconButton, Tabs } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { messages as piMessages } from "@earendil-works/pi-roam/v1/coding";
import {
	ActionRow,
	AddIcon,
	ChatBubbleIcon,
	CheckIcon,
	ChoiceRow,
	CloseIcon,
	ErrorLine,
	KeyboardArrowDownIcon,
	RowHeading,
	RowList,
	RowNote,
	RowSheet,
	useKindIcon,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarTitle } from "@earendil-works/pi-roam/v1/web/chrome";
import type { CodingScreenTitleProps, SessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import { PaneTabMenu } from "@earendil-works/pi-roam/v1/web/layout";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { ActsRow, NameActs, type NamedActs } from "./acts.tsx";
import { useMood } from "./awake.ts";
import { CreatureTile } from "./creature.tsx";
import { LineRows } from "./line-rows.tsx";
import { useShownSession } from "./shown.ts";
import styles from "./strip.module.css";
import { useCodingSession } from "./title.tsx";

/** A session names itself, always: in the title bar (`title.tsx`), on a phone too (`StudioStrip`). Anything else is Pi's to name. */
export function StudioScreenTitle({ shows, BuiltIn }: CodingScreenTitleProps) {
	return shows.kind === "session" ? null : <BuiltIn shows={shows} />;
}

const INFO = ["info"] as const;

export function StudioStrip({ tabs }: { readonly tabs: SessionTabs }) {
	const session = useCodingSession();
	const shown = useShownSession();
	const held = useWorkspace(shown, INFO);
	const mood = useMood(session);
	const [open, setOpen] = useState(false);
	const name = held.kind === "ready" ? held.held.data.info.name : "";
	return (
		<>
			{session !== undefined ? (
				<TitleBarTitle
					icon={<CreatureTile id={session} mood={mood} stand="title" />}
					title={
						<button
							aria-expanded={open}
							className={styles.name}
							data-studio-title=""
							onClick={() => setOpen(true)}
							type="button"
						>
							<span data-studio-name="">{name}</span>
							<KeyboardArrowDownIcon />
						</button>
					}
				/>
			) : null}
			{tabs.views.length > 1 || session === undefined ? (
				// In another app's page the bar is that app's: what the name opens there is behind a +.
				<Views onAdd={session === undefined ? () => setOpen(true) : undefined} tabs={tabs} />
			) : null}
			{open ? (
				<NameActs name={name} onClose={() => setOpen(false)} session={shown}>
					{(acts) => <Inside acts={acts} name={name} session={shown} tabs={tabs} />}
				</NameActs>
			) : null}
		</>
	);
}

/** Fewer than these are closed by their own ×: with more, all but one can be closed at once. */
const MANY = 3;

const inSight = (tab: Element | null | undefined) => tab?.scrollIntoView({ block: "nearest", inline: "nearest" });

/** The tabs in one row that scrolls: as Pi's, for whoever listens to the page and for the keys. */
function Views({ tabs, onAdd }: { readonly tabs: SessionTabs; readonly onAdd: (() => void) | undefined }) {
	const { t } = useMessages(piMessages);
	const row = useRef<HTMLDivElement>(null);
	useNewestInSight(row, tabs);
	return (
		<div className={styles.views} data-coding-strip="">
			<Tabs.List aria-label={t("views")} className={styles.list} ref={row}>
				{tabs.views.map((view) => (
					<span
						className={styles.view}
						data-active={view.shown ? "" : undefined}
						data-coding-chip={view.pane}
						data-coding-pending={view.pending ? "" : undefined}
						key={view.pane}
					>
						<Tabs.Tab
							className={styles.press}
							onClick={({ currentTarget }) =>
								view.shown ? inSight(currentTarget.parentElement) : tabs.show(view.pane)
							}
							onDoubleClick={() => tabs.keep(view.pane)}
							value={view.pane}
						>
							<span className={styles.title}>{view.title}</span>
							{view.unseen ? <span aria-label={t("unseen")} className={styles.unseen} role="img" /> : null}
						</Tabs.Tab>
						{view.shown && view.closable ? (
							<IconButton
								aria-label={t("closeView", view.title)}
								className={styles.close}
								data-coding-chip-close={view.pane}
								// The second tap of a double one, which keeps the tab, may meet the × that came under it.
								onClick={({ detail }) => (detail > 1 ? tabs.keep(view.pane) : tabs.close([view.pane]))}
							>
								<CloseIcon />
							</IconButton>
						) : null}
					</span>
				))}
			</Tabs.List>
			{onAdd === undefined ? null : (
				<IconButton
					aria-haspopup="dialog"
					aria-label={t("addView")}
					className={styles.end}
					data-coding-add=""
					onClick={onAdd}
				>
					<AddIcon />
				</IconButton>
			)}
			{tabs.views.length < MANY ? null : (
				<span className={styles.end}>
					<PaneTabMenu onClose={tabs.close} onShow={tabs.show} shown={tabs.shown} tabs={tabs.views} />
				</span>
			)}
		</div>
	);
}

/** Brings the tab shown in sight, and one that came with something new, also as titles come; a person's own scrolling stays. */
function useNewestInSight(row: RefObject<HTMLElement | null>, { views, shown }: SessionTabs): void {
	const seen = useRef<readonly string[]>(undefined);
	const all = views.map(({ pane }) => pane).join("\n");
	const unseen = views.flatMap((view) => (view.unseen ? [view.pane] : []));
	const fresh = unseen.findLast((pane) => seen.current?.includes(pane) === false);
	useLayoutEffect(() => {
		seen.current = unseen;
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: which tabs there are moves it, not what they say of themselves.
	useLayoutEffect(() => {
		const list = row.current;
		const target = list?.querySelector(`[data-coding-chip="${CSS.escape(fresh ?? shown)}"]`);
		if (!list || !target) return;
		const resized = new ResizeObserver(() => inSight(target));
		for (const tab of list.children) resized.observe(tab);
		return () => resized.disconnect();
	}, [all, shown, unseen.join("\n")]);
}

/** The longest the page's history takes to leave a sheet, and what there is to wait where it had none of its own. */
const BACK_MS = 400;

/**
 * Call it before a sheet is closed, and what it answers once that has gone: it is done when the page's history is back too.
 * A menu opened sooner would be closed by that, as by a person's Back.
 */
function pageBack(): () => Promise<unknown> {
	const back = new Promise((done) => addEventListener("popstate", () => setTimeout(done), { once: true }));
	return () => Promise.race([back, new Promise((done) => setTimeout(done, BACK_MS))]);
}

/** What can be done with the session, and what is in it: a press goes there, once the sheet has gone. */
function Inside({
	acts,
	name,
	session,
	tabs,
}: {
	readonly acts: NamedActs;
	readonly name: string;
	readonly session: WorkspaceId | undefined;
	readonly tabs: SessionTabs;
}) {
	const { t } = useMessages(piMessages);
	const iconOf = useKindIcon();
	const mood = useMood(session);
	const things = tabs.things.kind === "ready" ? tabs.things.rows : [];
	return (
		<RowSheet
			Icon={() => (session === undefined ? null : <CreatureTile id={session} mood={mood} />)}
			line={null}
			onClose={acts.ended}
			onRename={acts.rename}
			title={name}
		>
			{({ close, rename }) => {
				const go = (act: () => void) => () => {
					acts.then(act);
					close();
				};
				return (
					<>
						<ActsRow acts={acts} close={close} rename={rename} />
						<RowList>
							{tabs.views.map((view) => (
								<ChoiceRow
									current={view.shown}
									end={view.shown ? <CheckIcon /> : undefined}
									Icon={view.icon ?? ChatBubbleIcon}
									key={view.pane}
									name={view.title}
									onChoose={go(() => tabs.show(view.pane))}
								/>
							))}
						</RowList>
						<RowHeading>{t("open")}</RowHeading>
						<RowList>
							{things.map((thing) => (
								<ChoiceRow
									Icon={iconOf(thing.kind)}
									key={thing.thing}
									name={thing.name}
									onChoose={go(() => tabs.open({ kind: "thing", thing: thing.thing }))}
								/>
							))}
							{tabs.entries.map((entry) => (
								<ChoiceRow
									Icon={entry.icon}
									key={entry.part}
									name={entry.title}
									onChoose={go(() => tabs.open({ kind: "part", part: entry.part }))}
								/>
							))}
							{tabs.make === undefined ? null : (
								<ActionRow Icon={AddIcon} label={t("newAny")} onChoose={go(tabs.make)} plain />
							)}
						</RowList>
						{tabs.things.kind === "loading" ? <RowNote>{t("loading")}</RowNote> : null}
						{tabs.things.kind === "failed" ? (
							<ErrorLine text={`${t("thingsFailed")} ${tabs.things.error}`} />
						) : null}
						<LineRows
							go={(act) => () => {
								const left = pageBack();
								go(() => {
									const [chat] = tabs.views;
									if (chat !== undefined && !chat.shown) tabs.show(chat.pane);
									void left().then(act);
								})();
							}}
							session={session}
						/>
					</>
				);
			}}
		</RowSheet>
	);
}
