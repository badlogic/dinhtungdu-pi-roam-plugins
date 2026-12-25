// What a person queued, over the message field while it waits: a line each, to change, move, send now or take back. Pi
// keeps the queue, the same for every device, and it is read as Pi's own chat reads it; there the messages listed here
// take no room, so that each stands in one place. What others and agents queued stays in the chat, as Pi has it.
import { Button, Composer, IconButton } from "@earendil-works/elanor-react";
import type { PersonId, SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { MentionWhere } from "@earendil-works/pi-roam/v1/mentions";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ActionRow,
	ArrowUpwardIcon,
	CloseIcon,
	type ConversationView,
	createPortal,
	EditIcon,
	ErrorLine,
	ExpandLessIcon,
	type LiveState,
	Menu,
	MoreHorizIcon,
	plugin,
	RowList,
	RowSheet,
	SubdirectoryArrowRightIcon,
	useAction,
	useHeld,
	useMe,
	useMessages,
	useNarrowViewport,
	usePageSlot,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { type KeyboardEvent, type MouseEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { messages } from "./messages.ts";
import styles from "./waiting.module.css";
import { Waiting } from "./waiting.ts";
import { useDrag } from "./waiting-drag.ts";
import { useField, useSendInstead } from "./waiting-field.ts";
import { type Item, isOwn, moved, waitingOf } from "./waiting-line.ts";
import { holdsUpload, isBlank, partsOf, type Written, wordsOf, writtenOf } from "./waiting-words.ts";

/** A message that is changed in the field now: what it said, and what stood in the field before. */
type Editing = { readonly item: number; readonly said: string; readonly before: Written };

/** By conversation, on this device: a page that loads again finds the message still being changed, and not a new one. */
const Edited = plugin("tung.studio").pageSlot<{ readonly now: Editing | null }>("edited", {
	initial: { now: null },
	stored: { version: 1, parse: editedOf },
});

/** What another version stored, or anyone, may be anything. */
function editedOf(kept: unknown): { readonly now: Editing | null } | undefined {
	const { now } = (kept ?? {}) as { readonly now?: Partial<Editing> | null };
	if (now === null) return { now };
	const { item, said, before } = now ?? {};
	return typeof item === "number" && typeof said === "string" && Array.isArray(before)
		? { now: { item, said, before } }
		: undefined;
}

type Queued = Item & { readonly content?: Parameters<typeof writtenOf>[0] };
type Line = { readonly id: number; readonly written: Written; readonly words: string };

const VIEW = ["view"] as const;
const NOTHING = [] as const;
const NONE: readonly Queued[] = [];

/** In `composer`, which writes to `where`: over its field, the messages of the person that wait there. */
export function WaitingMessages({
	where,
	composer,
}: {
	readonly where: MentionWhere;
	readonly composer: HTMLElement | undefined;
}) {
	const me = useMe();
	const { session, conversation } = where;
	const place = usePlace(composer);
	if (me?.kind !== "person" || session === undefined || conversation === undefined || place === undefined) return null;
	return (
		<InField
			composer={composer}
			conversation={conversation}
			// Another conversation's are other messages, with nothing begun.
			key={`${session}/${conversation}`}
			me={me.person}
			place={place}
			session={session}
		/>
	);
}

/**
 * An element of ours over the composer's field: Pi has no slot there, and draws around it. Only under a chat (Pi's dock):
 * a field that writes to a conversation from another page has that page's own things over it.
 */
function usePlace(composer: HTMLElement | undefined): HTMLElement | undefined {
	const [place, setPlace] = useState<HTMLElement>();
	useEffect(() => {
		const field = composer?.closest("[data-main-foot]") && composer.querySelector("[data-composer-field]");
		if (!field) return;
		const made = document.createElement("div");
		made.className = styles.place ?? "";
		field.before(made);
		setPlace(made);
		return () => made.remove();
	}, [composer]);
	return place;
}

type Where = { readonly session: SessionId; readonly conversation: ConversationKey };

function InField({
	session,
	conversation,
	composer,
	place,
	me,
}: Where & {
	readonly composer: HTMLElement | undefined;
	readonly place: HTMLElement;
	readonly me: PersonId;
}) {
	const { t } = useMessages(messages);
	const feed = useHeld(AgentConversation, { session, conversation }, VIEW);
	const known = feed.kind === "ready" ? (feed.held.data.view as ConversationView | null) : null;
	const live = known?.docs?.["pi.live"] as LiveState | undefined;
	const inbox = known?.docs?.["pi.inbox"] as { readonly items?: readonly Queued[] } | undefined;
	const works = live?.run !== undefined;
	const items = inbox?.items ?? NONE;
	const lines = useMemo(
		() =>
			waitingOf(items, me, works).flatMap((item): readonly Line[] => {
				if (item.mode === "write") return [];
				const written = writtenOf(item.content ?? "", item.entry);
				return [{ id: item.id, written, words: wordsOf(written).replace(/\s+/g, " ").trim() }];
			}),
		[items, me, works],
	);
	const [{ now: editing }, setEdited] = usePageSlot(Edited, `${session}/${conversation}`);
	const field = useField(composer);
	const [said, setSaid] = useState<Said>();
	const asked = lines.length > 0 || editing !== null;
	const line = useHeld(Waiting, asked ? { session, conversation } : undefined, NOTHING);
	const does = line.kind === "ready" ? line.held.can.send : undefined;
	const send = feed.kind === "ready" ? feed.held.can.send : undefined;
	const action = useAction(does);
	const back = useAction(send);
	/** The order asked for, until Pi has it. */
	const [asking, setAsking] = useState<readonly number[]>();
	const shown = useMemo(() => inOrder(lines, asking), [lines, asking]);
	const ids = shown.map(({ id }) => id);
	const waits = editing !== null && items.some((item) => item.id === editing.item && isOwn(item, me));
	const gone = editing !== null && known !== null && !waits;

	/** Ends the change: what stood in the field is there again. */
	const leave = (focus = false) => {
		if (editing === null) return;
		setEdited({ now: null });
		field.write(editing.before, focus);
		setSaid(undefined);
	};
	const changing = useRef(false);
	const change = async (): Promise<boolean> => {
		if (editing === null) return true;
		const written = field.read();
		if (isBlank(written)) return false;
		if (holdsUpload(written)) {
			setSaid({ kind: "wrong", text: t("fileComing") });
			return false;
		}
		if (wordsOf(written) === editing.said) {
			leave();
			return true;
		}
		// Pressed twice, it goes once; what else was asked for meanwhile is no reason to wait.
		if (does === undefined || changing.current) return false;
		changing.current = true;
		const parts = partsOf(written);
		const done = await action.overlap((ctx) => does.change({ item: editing.item, parts }, ctx));
		changing.current = false;
		if (done.kind === "failed") setSaid({ kind: "wrong", text: done.error });
		// Too late: its words stay in the field, and the line over it says so.
		if (done.kind === "failed" || done.value === "gone") return false;
		leave();
		return true;
	};
	const edit = async ({ id, written }: Line) => {
		if (editing?.item === id) return field.write(field.read(), true);
		let before = field.read();
		if (editing !== null && !gone) {
			// The one begun before is done first; its own words are not what stood in the field.
			before = editing.before;
			if (!(await change())) return;
		} else if (holdsUpload(before)) return setSaid({ kind: "wrong", text: t("fileComing") });
		setSaid(undefined);
		setEdited({ now: { item: id, said: wordsOf(written), before } });
		field.write(written, true);
	};
	const takeBack = async ({ id, written }: Line) => {
		if (send === undefined) return;
		const done = await back.overlap((ctx) => send.withdraw({ item: id }, ctx));
		if (done.kind === "failed") return setSaid({ kind: "wrong", text: done.error });
		if (done.value === "gone") return setSaid({ kind: "wrong", text: t("takenAlready") });
		if (editing === null && field.read().length === 0) field.add(written);
		else setSaid({ kind: "back", written });
	};
	const order = async (next: readonly number[]) => {
		if (does === undefined) return;
		setAsking(next);
		// One moved again before Pi has answered: the last asking wins.
		const done = await action.overlap((ctx) => does.order({ items: [...next] }, ctx));
		if (done.kind === "failed") setSaid({ kind: "wrong", text: done.error });
		setAsking((latest) => (latest === next ? undefined : latest));
	};
	const now = async (id: number) => {
		if (does === undefined) return;
		const done = await action.overlap((ctx) => does.now({ item: id }, ctx));
		if (done.kind === "failed") setSaid({ kind: "wrong", text: done.error });
		else if (done.value === "gone") setSaid({ kind: "wrong", text: t("takenAlready") });
	};

	const { empty: blank } = Composer.useStatus();
	useSendInstead(composer, editing !== null && !gone, {
		send: async (tapped) => {
			if ((await change()) && tapped) field.rest();
		},
		leave: () => leave(true),
	});
	// The agent took it with nothing changed yet, or its words went as a message of their own: there is nothing to say.
	const over = gone && (blank || wordsOf(field.read()) === editing.said);
	// biome-ignore lint/correctness/useExhaustiveDependencies: once, as it is over.
	useEffect(() => {
		if (over) leave();
	}, [over]);
	useEffect(() => {
		if (said?.kind !== "back") return;
		const timer = setTimeout(() => setSaid(undefined), KEPT_MS);
		return () => clearTimeout(timer);
	}, [said]);

	// One that left the queue is out of the chat a frame later: until then it is not to be seen there. One sent now is.
	const away = useRef<readonly number[]>(ids);
	const inChat = (id: number) => !ids.includes(id) && items.some((item) => item.id === id);
	away.current = [...new Set([...away.current.slice(-50), ...ids])].filter((id) => !inChat(id));
	useAway(session, conversation, away.current);

	const late = gone && !over;
	// Or it was taken back elsewhere, or by stopping the agent.
	const has =
		late &&
		(known?.entries ?? []).some((entry) => {
			const message = entry.model?.[0];
			return message?.role === "user" && wordsOf(writtenOf(message.content, entry)) === editing.said;
		});
	if (shown.length === 0 && said === undefined && !late) return null;
	return createPortal(
		// biome-ignore lint/a11y/noStaticElementInteractions: it only keeps the focus where it is.
		<div className={styles.waiting} data-studio-waiting={shown.length} onMouseDown={keepFocus}>
			{works || shown.length === 0 ? null : (
				<div className={styles.note} data-studio-stopped="">
					<span className={styles.words}>{t("stoppedFirst")}</span>
					<Button
						data-studio-go-on=""
						density="compact"
						disabled={does === undefined}
						hierarchy="secondary"
						onClick={() => does && void action.run((ctx) => does.goOn(ctx))}
						pending={action.pending}
					>
						{shown.length === 1 ? t("sendOne") : t("sendAll", shown.length)}
					</Button>
				</div>
			)}
			<Lines
				busy={does === undefined}
				editing={late ? undefined : editing?.item}
				lines={shown}
				onDrop={(id, to) => void order(moved(ids, id, to))}
				onEdit={(line) => void edit(line)}
				onLeave={() => leave()}
				onNow={works ? (id) => void now(id) : undefined}
				onTakeBack={(line) => void takeBack(line)}
			/>
			{late ? (
				<div className={styles.note} data-studio-late="">
					<span className={styles.words}>{t(has ? "tooLate" : "waitsNoMore")}</span>
					<IconButton aria-label={t("discard")} data-studio-discard="" onClick={() => leave()}>
						<CloseIcon />
					</IconButton>
				</div>
			) : null}
			{said === undefined ? null : said.kind === "wrong" ? (
				<div className={styles.note}>
					<ErrorLine text={said.text} />
					<IconButton aria-label={t("close")} onClick={() => setSaid(undefined)}>
						<CloseIcon />
					</IconButton>
				</div>
			) : (
				<div className={styles.note} data-studio-taken-back="">
					<span className={styles.words}>{t("takenBack")}</span>
					<button
						className={styles.way}
						onClick={() => {
							field.add(said.written);
							setSaid(undefined);
						}}
						type="button"
					>
						{t("keepWords")}
					</button>
				</div>
			)}
		</div>,
		place,
	);
}

/** Something to say under the lines: what went wrong, or one taken back whose words had no room in the field. */
type Said = { readonly kind: "wrong"; readonly text: string } | { readonly kind: "back"; readonly written: Written };
const KEPT_MS = 10_000;

/** `lines` as they were asked to stand; one the asking didn't know comes last. */
function inOrder(lines: readonly Line[], order: readonly number[] | undefined): readonly Line[] {
	if (order === undefined) return lines;
	const at = ({ id }: Line) => (order.includes(id) ? order.indexOf(id) : order.length);
	return [...lines].sort((a, b) => at(a) - at(b));
}

/** Has the chat's rows of the same messages take no room: no height rather than no row, as the list finds its place by them. */
function useAway(session: SessionId, conversation: ConversationKey, ids: readonly number[]): void {
	const chat = `:is([data-coding-session="${session}"], [data-transcript-session="${session}"]) [data-transcript="${conversation}"]`;
	const rows = ids.map((id) => `:root ${chat} [data-row-key="q:${id}"]`).join();
	useLayoutEffect(() => {
		if (rows === "") return;
		// Before the page is painted. A sheet made here, as the page takes no style written into it.
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`${rows} { block-size: 0; padding-block: 0; overflow: clip; content-visibility: hidden; }`);
		document.adoptedStyleSheets.push(sheet);
		return () => {
			document.adoptedStyleSheets = document.adoptedStyleSheets.filter((each) => each !== sheet);
		};
	}, [rows]);
}

/** A press on what is over the field leaves the keyboard up. */
function keepFocus(event: MouseEvent): void {
	if (event.target instanceof Element && event.target.closest("button") !== null) event.preventDefault();
}

type Does = {
	readonly busy: boolean;
	readonly editing: number | undefined;
	readonly lines: readonly Line[];
	readonly onEdit: (line: Line) => void;
	readonly onLeave: () => void;
	readonly onDrop: (id: number, to: number) => void;
	/** None while no agent works: then all go together. */
	readonly onNow: ((id: number) => void) | undefined;
	readonly onTakeBack: (line: Line) => void;
};

function Lines({ lines, editing, busy, onDrop, ...does }: Does) {
	const { t } = useMessages(messages);
	const { drag, handle, shift } = useDrag(lines.length, onDrop);
	const start = lines.findIndex(({ id }) => id === drag?.id);
	const list = useRef<HTMLOListElement>(null);
	// The one just queued is in sight, where there are many.
	const newest = Math.max(0, ...lines.map(({ id }) => id));
	useEffect(() => {
		if (newest > 0) list.current?.scrollTo({ top: list.current.scrollHeight });
	}, [newest]);
	// Where there is more of it, it fades out.
	const [more, setMore] = useState("");
	const look = () => {
		const { scrollTop = 0, scrollHeight = 0, clientHeight = 0 } = list.current ?? {};
		setMore(`${scrollTop > 2 ? "above " : ""}${scrollTop + clientHeight < scrollHeight - 2 ? "below" : ""}`);
	};
	// biome-ignore lint/correctness/useExhaustiveDependencies: as lines come and go.
	useLayoutEffect(look, [lines.length]);
	useEffect(() => {
		if (editing !== undefined) list.current?.querySelector("[data-edited]")?.scrollIntoView({ block: "nearest" });
	}, [editing]);
	if (lines.length === 0) return null;
	return (
		<ol
			aria-label={t("waiting")}
			className={styles.lines}
			data-dragging={drag === undefined ? undefined : ""}
			data-more={more}
			onScroll={look}
			ref={list}
		>
			{lines.map((line, at) => {
				const { id, words } = line;
				const by = shift(id, at, start);
				const edited = editing === id;
				return (
					<li
						className={styles.line}
						data-dragged={drag?.id === id ? "" : undefined}
						data-edited={edited ? "" : undefined}
						data-studio-waits={id}
						key={id}
						style={by === 0 ? undefined : { transform: `translateY(${by}px)` }}
					>
						{edited || lines.length === 1 ? (
							<span className={styles.sign}>{edited ? <EditIcon /> : <SubdirectoryArrowRightIcon />}</span>
						) : (
							<button
								aria-label={t("movePlace", at + 1, lines.length)}
								className={styles.grip}
								data-studio-grip=""
								disabled={busy}
								onKeyDown={(event: KeyboardEvent) => {
									const to = at + (event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0);
									if (to === at || to < 0 || to >= lines.length) return;
									event.preventDefault();
									onDrop(id, to);
								}}
								type="button"
								{...handle(id, at)}
							>
								<Grip />
							</button>
						)}
						<button
							className={styles.press}
							data-studio-change=""
							onClick={() => does.onEdit(line)}
							title={t("changeIt")}
							type="button"
						>
							<span className={styles.words}>{words}</span>
						</button>
						{edited ? (
							<button className={styles.way} data-studio-leave="" onClick={does.onLeave} type="button">
								{t("cancel")}
							</button>
						) : (
							<span className={styles.ends}>
								<More
									busy={busy}
									onNow={does.onNow && (() => does.onNow?.(id))}
									onTakeBack={() => does.onTakeBack(line)}
									onUp={at === 0 ? undefined : () => onDrop(id, at - 1)}
									words={words}
								/>
								<IconButton
									aria-label={t("takeBack")}
									data-studio-take-back=""
									onClick={() => does.onTakeBack(line)}
								>
									<CloseIcon />
								</IconButton>
							</span>
						)}
					</li>
				);
			})}
		</ol>
	);
}

/** Six dots: what it is on can be dragged. */
const Grip = () => (
	<svg aria-hidden="true" fill="currentColor" viewBox="0 0 16 16">
		{[4, 8, 12].flatMap((y) => [5.75, 10.25].map((x) => <circle cx={x} cy={y} key={`${x}/${y}`} r="1.15" />))}
	</svg>
);

/** What else can be done with one: a menu on a desktop, a sheet on a phone. */
function More({
	words,
	busy,
	onUp,
	onNow,
	onTakeBack,
}: {
	readonly words: string;
	readonly busy: boolean;
	readonly onUp: (() => void) | undefined;
	readonly onNow: (() => void) | undefined;
	readonly onTakeBack: () => void;
}) {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const popup = usePopup();
	const [open, setOpen] = useState(false);
	const rows = [
		{ name: "now", label: t("sendNow"), Icon: ArrowUpwardIcon, does: onNow },
		{ name: "up", label: t("moveUp"), Icon: ExpandLessIcon, does: onUp },
		{ name: "back", label: t("takeBack"), Icon: CloseIcon, does: onTakeBack },
	].flatMap(({ does, ...row }) => (does === undefined ? [] : [{ ...row, does }]));
	// Taking it back has its cross.
	if (rows.length === 1) return null;
	const button = (
		<IconButton
			aria-label={t("moreOf")}
			data-studio-more=""
			disabled={busy}
			{...(narrow ? { onClick: () => setOpen(true) } : {})}
		>
			<MoreHorizIcon />
		</IconButton>
	);
	if (narrow)
		return (
			<>
				{button}
				{open ? (
					<RowSheet
						data={{ "data-studio-waiting-sheet": "" }}
						Icon={SubdirectoryArrowRightIcon}
						line={t("waits")}
						onClose={() => setOpen(false)}
						title={words}
					>
						{({ close }) => (
							<RowList>
								{rows.map(({ name, label, Icon, does }) => (
									<ActionRow
										data={{ "data-studio-does": name }}
										Icon={Icon}
										key={name}
										label={label}
										onChoose={() => {
											does();
											close();
										}}
										plain
									/>
								))}
							</RowList>
						)}
					</RowSheet>
				) : null}
			</>
		);
	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger render={button} />
			<Menu.Portal>
				<Menu.Positioner align="end" side="top" sideOffset={4}>
					<Menu.Popup>
						{rows.map(({ name, label, Icon, does }) => (
							<Menu.Item data-studio-does={name} icon={<Icon />} key={name} onClick={does}>
								{label}
							</Menu.Item>
						))}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
