// The tabs on every page (a page hold): a floating bar at a phone's bottom, a rail at a desktop window's start. The page
// gives them their room by CSS alone (`tabs.module.css`), so what Pi draws is untouched. Holding a tab, or + on the
// rail, customizes: the tabs themselves are edited, with everything that can be one listed beside or above them.
import { Button, IconButton } from "@earendil-works/elanor-react";
import { RequestInbox, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddIcon,
	CheckIcon,
	ChoiceRow,
	CloseSmallIcon,
	ErrorLine,
	homePath,
	LockIcon,
	PiMark,
	RowHeading,
	RowList,
	SwitchRow,
	useAction,
	useHeld,
	useLinkHref,
	useMe,
	useMessages,
	useNarrowViewport,
	usePageSlot,
	usePageView,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { CommandMenuButton } from "@earendil-works/pi-roam/v1/web/commands";
import { type PageShown, pageOf, useDrawnPage, useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import {
	createContext,
	type KeyboardEvent,
	type PointerEvent,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { type Drag, press, takeDrops, useDrag } from "./drag.ts";
import { type Entry, useEntries } from "./entries.tsx";
import { AppRows, BuiltInRows, ProjectRows, SpaceRows } from "./lists.tsx";
import { messages } from "./messages.ts";
import {
	activeTab,
	added,
	has,
	isFixed,
	keyOf,
	MAX,
	moved,
	removed,
	replaced,
	START,
	type Tab,
	type Where,
} from "./model.ts";
import { LibraryApp } from "./plugin.ts";
import { CLOSED, EditingSlot, LastSlot, takeAsks, useTabs } from "./state.ts";
import styles from "./tabs.module.css";

const APPS = { coding: CodingApp, library: LibraryApp } as const;
const SHEET = "customize";

function whereOf(page: PageShown): Where | undefined {
	if (page.kind !== "app" && page.kind !== "target") return undefined;
	const { target } = page;
	return {
		app: page.kind === "app" ? page.app.id : undefined,
		piece: page.kind === "app" ? page.piece[0] : undefined,
		path: page.path.map((row) => row.workspace),
		place: target?.kind === "workspace" ? target.workspace : undefined,
		thing: target?.kind === "thing" ? target.thing : undefined,
	};
}

/**
 * In a place's tab the sidebar's tree shows that place alone: Pi's own tree with its other rows left out, so every fold,
 * menu and drag stays. Pinned stays whole (the tree leaves its sessions out). A tree without the place shows whole.
 */
function narrowed(workspace: WorkspaceId): string {
	const own = `[data-coding-item="${CSS.escape(workspace)}"]`;
	return `[data-coding-places]:has(${own}) [data-coding-item]:not(${own}, :has(${own}), ${own} *) { display: none; }`;
}

/** How many requests wait for the person; `0` until known. */
function useWaiting(): number {
	const me = useMe();
	const hold = useHeld(RequestInbox, me?.kind === "person" ? {} : undefined, REVISION);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const revision = held?.data.revision;
	const { overlap } = useAction(held);
	const [count, setCount] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new revision is what asks again.
	useEffect(() => {
		if (held === undefined) return;
		let on = true;
		void overlap((ctx) => held.plain.count({}, ctx)).then((reply) => {
			if (on && reply.kind === "done") setCount(reply.value ?? 0);
		});
		return () => {
			on = false;
		};
	}, [held, revision, overlap]);
	return count;
}
const REVISION = ["revision"] as const;

/** Whether an on-screen keyboard is up: the bar then leaves its room to what is typed. */
function useKeyboardUp(): boolean {
	const [up, setUp] = useState(false);
	useEffect(() => {
		const view = window.visualViewport;
		if (!view) return;
		let width = 0;
		let tallest = 0;
		const measure = () => {
			const wide = Math.round(view.width * view.scale);
			const height = view.height * view.scale;
			tallest = wide === width ? Math.max(tallest, height) : height;
			width = wide;
			setUp(height < tallest - 150);
		};
		measure();
		view.addEventListener("resize", measure);
		return () => view.removeEventListener("resize", measure);
	}, []);
	return up;
}

export function Dock() {
	const next = usePageView();
	const page = useDrawnPage(next);
	// An app that keeps its reader in (no title bar unless it says so) keeps the tabs out too.
	return page.kind === "app" && page.app.chrome === "app" ? null : <Tabs page={page} settled={page === next} />;
}

function Tabs({
	page,
	settled,
}: {
	readonly page: PageShown;
	/** Whether `page` is the address's own, not the one still drawn while the next loads. */
	readonly settled: boolean;
}) {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const keyboard = useKeyboardUp() && narrow;
	const { tabs, names, setTabs, setNames, error } = useTabs();
	const [editing, setEditing] = usePageSlot(EditingSlot);
	const [last, setLast] = usePageSlot(LastSlot);
	const waiting = useWaiting();
	const based = useLinkHref();
	const entries = useEntries(tabs);
	const drag = useDrag();
	const list = useRef<HTMLElement>(null);
	const sheet = useSheet();
	const customizing = editing.open;
	const { pending } = editing;

	// The page's room for the tabs.
	useLayoutEffect(() => {
		const root = document.documentElement;
		if (!keyboard) root.dataset.tungTabs = narrow ? "bar" : names ? "rail-names" : "rail";
		return () => {
			delete root.dataset.tungTabs;
		};
	}, [narrow, names, keyboard]);
	// The sidebar's own Inbox button goes while the tabs have it.
	const inbox = tabs.some((tab) => keyOf(tab) === "inbox");
	useLayoutEffect(() => {
		document.documentElement.toggleAttribute("data-tung-inbox", inbox);
		return () => document.documentElement.removeAttribute("data-tung-inbox");
	}, [inbox]);

	// The tab the page belongs to, and where it was left.
	const where = useMemo(() => whereOf(page), [page]);
	const before = useRef<string>(undefined);
	const active = where === undefined ? undefined : activeTab(tabs, where, before.current, APPS);
	const activeKey = active && keyOf(active);
	// An address by a target's ids alone is still on its way to its full one.
	const arrived = useRoute().kind !== "at" && settled;
	const address = pageOf(`${location.pathname}${location.search}`);
	useEffect(() => {
		if (activeKey === undefined || !arrived) return;
		before.current = activeKey;
		setLast((now) => {
			if (now[activeKey] === address) return now;
			// Only the tabs there are: what is kept stays small.
			const kept = Object.entries(now).filter(([key]) => tabs.some((tab) => keyOf(tab) === key));
			return { ...Object.fromEntries(kept), [activeKey]: address };
		});
	}, [activeKey, address, arrived, setLast, tabs]);

	// Customizing is a sheet for Back: it opens with the slot and ends it.
	const { open, close, isOpen } = sheet;
	const shown = isOpen(SHEET);
	useEffect(() => {
		if (customizing) open(SHEET, { ended: () => setEditing(CLOSED) });
	}, [customizing, open, setEditing]);
	const edit = () => setEditing({ open: true, pending: undefined });
	const finish = () => (shown ? close() : setEditing(CLOSED));

	const swapIn = (old: Tab, tab: Tab) => {
		setTabs(replaced(tabs, old, tab));
		setEditing({ open: customizing, pending: undefined });
	};
	const pick = (tab: Tab) => {
		if (isFixed(tab)) return;
		if (has(tabs, tab)) return setTabs(removed(tabs, tab));
		if (tabs.length < MAX) return setTabs(added(tabs, tab));
		setEditing({ open: true, pending: pending !== undefined && keyOf(pending) === keyOf(tab) ? undefined : tab });
	};

	/** The place among the tabs a point is over; none away from them. */
	const slots = customizing ? MAX : tabs.length;
	const slotAt = ({ x, y }: Drag): number | undefined => {
		const box = list.current?.getBoundingClientRect();
		if (box === undefined) return undefined;
		const near = 48;
		if (x < box.left - near || x > box.right + near || y < box.top - near || y > box.bottom + near) return undefined;
		const part = narrow ? (x - box.left) / box.width : (y - box.top) / box.height;
		const along = narrow && getComputedStyle(document.documentElement).direction === "rtl" ? 1 - part : part;
		return Math.max(0, Math.min(slots - 1, Math.floor(along * slots)));
	};
	const over = drag && slotAt(drag);
	const order = drag?.from === "tabs" && over !== undefined ? moved(tabs, drag.tab, over).map(keyOf) : tabs.map(keyOf);
	const dropped = (done: Drag) => {
		const at = slotAt(done);
		if (at === undefined) return;
		if (done.from === "tabs") return setTabs(moved(tabs, done.tab, at));
		const old = tabs[at];
		if (tabs.length < MAX) setTabs(added(tabs, done.tab, Math.min(at, tabs.length)));
		else if (old !== undefined) swapIn(old, done.tab);
	};
	const asked = (tab: Tab) => {
		if (has(tabs, tab)) return;
		if (tabs.length < MAX) setTabs(added(tabs, tab));
		else setEditing({ open: true, pending: tab });
	};
	// As a sheet of the page's own making: its security policy takes no inline styles.
	const narrowTo = active?.kind === "place" ? active.workspace : undefined;
	useLayoutEffect(() => {
		if (narrowTo === undefined) return;
		const rule = new CSSStyleSheet();
		rule.replaceSync(narrowed(narrowTo));
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, rule];
		return () => {
			document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== rule);
		};
	}, [narrowTo]);
	const asks = useRef(asked);
	const drops = useRef(dropped);
	useLayoutEffect(() => {
		drops.current = dropped;
		asks.current = asked;
	});
	useEffect(() => takeDrops({ dropped: (done) => drops.current(done) }), []);
	useEffect(() => takeAsks((tab) => asks.current(tab)), []);

	if (keyboard) return null;
	const act = (entry: Entry) => (pending === undefined ? pick(entry.tab) : swapIn(entry.tab, pending));
	const keys = (entry: Entry) => (event: KeyboardEvent) => {
		const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key];
		if (by === undefined) return;
		event.preventDefault();
		setTabs(moved(tabs, entry.tab, Math.max(0, order.indexOf(entry.key) + by)));
	};
	const pressed = (entry: Entry) => (event: PointerEvent) =>
		press(event, { tab: entry.tab, name: entry.name, from: "tabs", held: customizing ? undefined : edit });

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: Escape from anywhere in it ends customizing, as Done does.
		<div
			className={styles.dock}
			data-customizing={customizing ? "" : undefined}
			data-form={narrow ? "bar" : "rail"}
			data-names={names ? "" : undefined}
			data-picking={pending === undefined ? undefined : ""}
			data-tung-dock=""
			onKeyDown={(event) => {
				if (event.key !== "Escape" || !customizing) return;
				event.preventDefault();
				finish();
			}}
			role="presentation"
		>
			{customizing ? (
				<Customize
					error={error}
					finish={finish}
					names={names}
					page={page}
					pending={pending}
					pick={pick}
					reset={() => setTabs(START)}
					setNames={setNames}
					tabs={tabs}
				/>
			) : null}
			<nav aria-label={t("tabs")} className={styles.bar}>
				{narrow ? null : (
					<a aria-label={t("home")} className={styles.mark} data-tung-home="" href={based(homePath([]))}>
						<PiMark size={24} />
					</a>
				)}
				<section aria-label={t(customizing ? "yourTabs" : "tabs")} className={styles.list} ref={list}>
					{entries.map((entry) => {
						const at = order.indexOf(entry.key);
						const count = entry.key === "inbox" ? waiting : 0;
						const look = {
							className: styles.tab,
							"data-lifted": drag?.from === "tabs" && keyOf(drag.tab) === entry.key ? "" : undefined,
							"data-over":
								drag?.from === "list" && over === at && tabs.length >= MAX && !isFixed(entry.tab)
									? ""
									: undefined,
							"data-tung-tab": entry.key,
							draggable: false,
							onPointerDown: pressed(entry),
							style: { order: at },
						};
						const inside = (
							<>
								{entry.icon}
								<span className={styles.name}>{entry.name}</span>
							</>
						);
						if (customizing)
							return (
								<button
									{...look}
									aria-label={t(
										isFixed(entry.tab) ? "fixed" : pending === undefined ? "remove" : "replace",
										entry.name,
									)}
									data-fixed={isFixed(entry.tab) ? "" : undefined}
									key={entry.key}
									onClick={() => (isFixed(entry.tab) ? undefined : act(entry))}
									onKeyDown={keys(entry)}
									type="button"
								>
									{inside}
									{isFixed(entry.tab) || pending !== undefined ? null : (
										<span aria-hidden="true" className={styles.remove}>
											<CloseSmallIcon />
										</span>
									)}
								</button>
							);
						if (entry.state !== "ready") return null;
						const current = entry.key === activeKey;
						return (
							<a
								{...look}
								aria-current={current ? "page" : undefined}
								aria-label={count > 0 ? t("inboxWaiting", count) : entry.name}
								// Pressed again, a tab goes to its start.
								href={current ? entry.href : (last[entry.key] ?? entry.href)}
								key={entry.key}
								// What it leads to belongs to the tab pressed, also where another tab names its place.
								onClick={() => {
									before.current = entry.key;
								}}
								onContextMenu={(event) => {
									event.preventDefault();
									edit();
								}}
							>
								{inside}
								{count > 0 ? (
									<span aria-hidden="true" className={styles.count}>
										{count > 99 ? "99+" : count}
									</span>
								) : null}
								{narrow || names ? null : (
									<span aria-hidden="true" className={styles.tip}>
										{entry.name}
									</span>
								)}
							</a>
						);
					})}
					{customizing
						? Array.from({ length: MAX - tabs.length }, (_, at) => (
								<span
									className={styles.empty}
									data-over={drag?.from === "list" && over !== undefined && at === 0 ? "" : undefined}
									// biome-ignore lint/suspicious/noArrayIndexKey: the free places are all alike.
									key={at}
									style={{ order: MAX + at }}
								/>
							))
						: null}
				</section>
				{narrow ? null : (
					<IconButton
						aria-label={t("customize")}
						aria-pressed={customizing}
						data-tung-customize=""
						density="default"
						hierarchy="tertiary"
						onClick={customizing ? finish : edit}
					>
						{customizing ? <CheckIcon /> : <AddIcon />}
					</IconButton>
				)}
				{narrow ? null : (
					<span className={styles.search}>
						<CommandMenuButton tipSide="inline-end" />
					</span>
				)}
			</nav>
			{drag ? (
				<div
					className={styles.ghost}
					data-touch={drag.touch ? "" : undefined}
					style={{ left: drag.x, top: drag.y }}
				>
					{drag.name}
				</div>
			) : null}
		</div>
	);
}

/** Everything that can be a tab, beside the rail or above the bar. */
function Customize({
	page,
	tabs,
	pending,
	pick,
	finish,
	names,
	setNames,
	reset,
	error,
}: {
	readonly page: PageShown;
	readonly tabs: readonly Tab[];
	readonly pending: Tab | undefined;
	readonly pick: (tab: Tab) => void;
	readonly finish: () => void;
	readonly names: boolean;
	readonly setNames: (names: boolean) => void;
	readonly reset: () => void;
	readonly error: string | undefined;
}) {
	const { t } = useMessages(messages);
	const [pendingEntry] = useEntries(useMemo(() => (pending === undefined ? [] : [pending]), [pending]));
	const done = useRef<HTMLButtonElement>(null);
	// Where it opens, and again where the tab that had the focus was taken out: Escape and Tab go on from there.
	// biome-ignore lint/correctness/useExhaustiveDependencies: a change of the tabs is what may drop the focus.
	useEffect(() => {
		const dock = done.current?.closest("[data-tung-dock]");
		if (!dock?.contains(document.activeElement)) done.current?.focus({ preventScroll: true });
	}, [tabs]);
	const here = useMemo((): Tab[] => {
		if (page.kind !== "app" && page.kind !== "target") return [];
		const { target } = page;
		if (target?.kind === "thing") return [{ kind: "thing", workspace: target.workspace, thing: target.thing }];
		const row = page.path.at(-1);
		// A session stays in Chats, where it can be pinned; Global is where every tab starts.
		if (target?.kind === "workspace" && page.path.length > 1 && row?.kind !== SessionWorkspace.name)
			return [{ kind: "place", workspace: target.workspace }];
		return [];
	}, [page]);
	const [hereEntry] = useEntries(here);
	const free = MAX - tabs.length;
	return (
		<>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: Done and Escape close it too. */}
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: Done and Escape close it too. */}
			<div className={styles.scrim} onClick={finish} />
			<section aria-label={t("yourTabs")} className={styles.panel} data-tung-panel="">
				<header className={styles.head}>
					<h2>{t("yourTabs")}</h2>
					<Button hierarchy="primary" onClick={finish} ref={done}>
						{t("done")}
					</Button>
				</header>
				<p aria-live="polite" className={styles.hint} data-now={pending === undefined ? undefined : ""}>
					{pendingEntry !== undefined ? t("choose", pendingEntry.name) : free > 0 ? t("free", free) : t("full")}
				</p>
				<ErrorLine text={error} />
				<Pick.Provider value={pick}>
					<div className={styles.picks}>
						{hereEntry?.state === "ready" ? (
							<section>
								<RowHeading>{t("thisPage")}</RowHeading>
								<RowList>
									<PickRow entry={hereEntry} />
								</RowList>
							</section>
						) : null}
						<AppRows Row={PickRow} />
						<ProjectRows Row={PickRow} />
						<SpaceRows Row={PickRow} />
						<BuiltInRows Row={PickRow} />
					</div>
				</Pick.Provider>
				<footer className={styles.foot}>
					<div>
						<RowList>
							<SwitchRow checked={names} label={t("names")} onChange={setNames} />
						</RowList>
					</div>
					<Button hierarchy="secondary" onClick={reset}>
						{t("reset")}
					</Button>
				</footer>
			</section>
		</>
	);
}

const Pick = createContext<(tab: Tab) => void>(() => undefined);

/** One row of the panel: a press adds it, takes it out, or asks which tab it replaces. */
function PickRow({ entry }: { readonly entry: Entry }) {
	const { t } = useMessages(messages);
	const pick = useContext(Pick);
	const mine = has(useTabs().tabs, entry.tab);
	const [{ pending }] = usePageSlot(EditingSlot);
	const fixed = isFixed(entry.tab);
	const icon = useCallback(() => entry.icon, [entry.icon]);
	return (
		<div
			className={styles.pick}
			data-chosen={pending !== undefined && keyOf(pending) === entry.key ? "" : undefined}
			data-tung-pick={entry.key}
			onPointerDown={(event) =>
				mine || fixed ? undefined : press(event, { tab: entry.tab, name: entry.name, from: "list" })
			}
			role="presentation"
		>
			<ChoiceRow
				end={fixed ? <LockIcon /> : mine ? <CheckIcon /> : <AddIcon />}
				Icon={icon}
				name={entry.name}
				{...(fixed ? { description: t("stays") } : { onChoose: () => pick(entry.tab) })}
			/>
		</div>
	);
}
