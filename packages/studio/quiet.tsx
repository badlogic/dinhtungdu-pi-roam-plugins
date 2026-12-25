// What comes from anyone but a person, quietly: another session's agent, a subagent, a plugin's news. By Pi's own Detail
// level it takes no room at all (Answers only, Standard) or is a line (With thinking, Every step) that says who, and in
// a few words what, with the time; a press unfolds the whole of it in its place, with the way to who sent it. Pi
// draws the message; this stands where it says who sent it, and the rest of the message follows it (`quiet.module.css`).
// A person's message, and what failed, stay as Pi has them, and what a plugin draws itself stays the plugin's.
import { Message } from "@earendil-works/elanor-react";
import { type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type ConversationKey, inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, type EntriesPage } from "@earendil-works/pi-roam/v1/sessions";
import {
	ChatBubbleIcon,
	type ConversationView,
	createPortal,
	type EntryRecord,
	ExpandMoreIcon,
	ForumIcon,
	ShapesIcon,
	SmartToyIcon,
	useAction,
	useHeld,
	useLinks,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type SenderLineProps, useOpenConversation } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	type MouseEvent as Press,
	type RefObject,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { DetailLevel, showsAll } from "./detail.ts";
import { plain } from "./doing.ts";
import { messages } from "./messages.ts";
import styles from "./quiet.module.css";
import { leaveRuns, onRuns, runsShown, setQuiet, threadOf, watchRuns } from "./quiet-runs.ts";

type Sender = SenderLineProps["sender"];
type Quiet = Exclude<Sender, { readonly kind: "person" }>;

/** The lines unfolded, by conversation and entry: they stay so while the page is open, wherever the person goes. */
const unfolded = new Set<string>();

export function QuietSender({ sender }: SenderLineProps) {
	if (sender.kind === "person") return <Named sender={sender} />;
	// A failure is for the person to see.
	if (sender.kind === "subagent" && sender.outcome === "failed") return <Named sender={sender} />;
	return <QuietLine sender={sender} />;
}

/** What the page has around the line, once it is on it. */
type Around = {
	readonly key: string | undefined;
	/** The words of the message; `undefined` where a plugin draws it. */
	readonly words: string | undefined;
	readonly waits: boolean;
};

function QuietLine({ sender }: { readonly sender: Quiet }) {
	const { t } = useMessages(messages);
	const line = useRef<HTMLDivElement>(null);
	const button = useRef<HTMLButtonElement>(null);
	const [around, setAround] = useState<Around>();
	const [open, setOpen] = useState(false);
	useLayoutEffect(() => {
		const at = line.current;
		if (at === null) return;
		const anchor = at.closest<HTMLElement>("[data-scroll-anchor]")?.dataset.scrollAnchor ?? "";
		const key = anchor.startsWith("entry:") ? `${threadOf(at)}:${anchor}` : undefined;
		const rest = [...(at.parentElement?.children ?? [])].filter((each) => each !== at);
		const drawn = rest.some((each) => each.hasAttribute("data-transcript-drawn"));
		const text = rest.find((each) => each.id !== "");
		// Pi unfolds a long message that is jumped to by the button that names its text: this is the one now.
		if (text !== undefined) button.current?.setAttribute("aria-controls", text.id);
		setAround({
			key,
			words: drawn ? undefined : plain((text ?? rest[0])?.textContent ?? ""),
			waits: at.closest("[data-pending]") !== null,
		});
		setOpen(key !== undefined && unfolded.has(key));
		// Before the list measures its rows, not only before they are painted: one that shrinks after leaves its end.
		if (drawn) at.removeAttribute("data-quiet-line");
		watchRuns(at);
	}, []);
	const drawn = around !== undefined && around.words === undefined;
	useLayoutEffect(() => {
		if (around !== undefined && line.current !== null) watchRuns(line.current);
	}, [around]);
	useLayoutEffect(() => {
		if (open && line.current !== null) bringInSight(line.current);
	}, [open]);
	if (drawn) return <Named mark={line} sender={sender} />;
	const press = ({ currentTarget }: Press) => {
		// By what it says and not by turning it: a jump to the message may press it twice before it is drawn anew.
		const now = currentTarget.getAttribute("aria-expanded") !== "true";
		if (around?.key !== undefined) unfolded[now ? "add" : "delete"](around.key);
		setOpen(now);
	};
	const Icon = sender.kind === "plugin" ? ShapesIcon : sender.kind === "agent" ? ChatBubbleIcon : SmartToyIcon;
	return (
		<div className={styles.line} data-quiet-line="" data-studio-said={open ? "open" : "folded"} ref={line}>
			<button aria-expanded={open} className={styles.press} onClick={press} ref={button} type="button">
				<Icon />
				<Message.Sender className={styles.words} render={<span />}>
					<Words of={sender} said={around?.words ?? ""} />
				</Message.Sender>
				<span className={styles.time}>
					{" · "}
					{around?.waits === true ? t("quietWaits") : <Message.Time className={styles.clock} />}
				</span>
				<ExpandMoreIcon />
			</button>
			{open && around?.key !== undefined ? <Way entry={around.key} sender={sender} /> : null}
		</div>
	);
}

/** Who, and what in a few words: an agent's are its own to say once it is unfolded, a plugin's are the news. */
function Words({ of: sender, said: words }: { readonly of: Quiet; readonly said: string }): string {
	const { t } = useMessages(messages);
	switch (sender.kind) {
		case "agent":
			return sender.title === undefined ? words || t("quietNote") : t("quietFrom", sender.title);
		case "subagent":
			return sender.outcome === "answered"
				? t("quietDone", sender.name)
				: sender.outcome === "stopped"
					? t("quietStopped", sender.name)
					: t("quietFrom", sender.name);
		case "plugin":
			// "Checks finished" of Checks says it already.
			return words === "" || words.startsWith(sender.name) ? words || sender.name : `${sender.name}: ${words}`;
	}
}

/** How far under the list's upper edge the line of a long text stands, clear of where rows fade out. */
const HEAD = 40;

/**
 * Brings the text just unfolded in sight: all of it where there is room, else from its line on. At its end a
 * conversation goes along with what grows there, which would push the line of a long text out of sight: a few pixels
 * up, and it stays, as when a person scrolls up.
 */
function bringInSight(line: HTMLElement): void {
	const list = line.closest<HTMLElement>("[data-transcript-scroller]");
	const row = line.closest<HTMLElement>("[data-scroll-anchor]");
	if (list === null || row === null) return;
	const [seen, whole] = [list.getBoundingClientRect(), row.getBoundingClientRect()];
	const under = whole.bottom - seen.bottom;
	const room = whole.top - seen.top - HEAD;
	if (under <= 0 || room <= 0) return;
	const to = list.scrollTop + Math.min(under, room);
	list.scrollTop -= 3;
	// Pi hears of that first, in the same frame.
	requestAnimationFrame(() => {
		list.scrollTop = to;
	});
}

/** The way to who sent it: the other session, or a subagent's view. */
function Way({ sender, entry }: { readonly sender: Quiet; readonly entry: string }) {
	const { t } = useMessages(messages);
	const open = useOpenConversation();
	if (sender.kind === "agent" && sender.title !== undefined) return <SessionWay entry={entry} />;
	if (sender.kind !== "subagent" || open === undefined) return null;
	return (
		<button className={styles.way} data-studio-way="" onClick={() => open(sender.conversation)} type="button">
			{t("open")}
		</button>
	);
}

const VIEW = ["view"] as const;

/** Pi says a message's session by name alone here: which one it is stands in the entry, as the page or Pi has it. */
function SessionWay({ entry }: { readonly entry: string }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const [where = "", number = ""] = entry.split(":entry:");
	const [session = "", conversation = ""] = where.split("/");
	const at = { session: sessionOf(session as WorkspaceId), conversation: conversation as ConversationKey };
	const hold = useHeld(AgentConversation, at, VIEW);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const read = held?.can.read;
	const { overlap } = useAction(read);
	const [asked, setAsked] = useState<SessionId>();
	const known = senderIn((held?.data.view as ConversationView | null | undefined)?.entries ?? [], number) ?? asked;
	useEffect(() => {
		if (read === undefined || known !== undefined) return;
		const id = Number(number) as EntryRecord["id"];
		void overlap((ctx) => read.entries({ minEntry: id, maxEntry: id, limit: 1 }, ctx)).then((reply) => {
			if (reply.kind === "done") setAsked(senderIn((reply.value as EntriesPage).items as EntryRecord[], number));
		});
	}, [read, known, number, overlap]);
	if (known === undefined) return null;
	return (
		<a
			className={styles.way}
			data-studio-way=""
			href={links.href({ kind: "workspace", workspace: known as unknown as WorkspaceId })}
		>
			{t("open")}
		</a>
	);
}

function senderIn(entries: readonly EntryRecord[], number: string): SessionId | undefined {
	const author = inputAuthor(entries.find(({ id }) => String(id) === number));
	return author?.kind === "agent" ? author.session : undefined;
}

/** Who sent it over the message, as Pi has it: a person, one that failed, and what a plugin draws itself. */
function Named({ sender, mark }: { readonly sender: Sender; readonly mark?: RefObject<HTMLDivElement | null> }) {
	const { t } = useMessages(messages);
	const open = useOpenConversation();
	if (sender.kind === "person")
		return <Message.Sender data-transcript-sender="person">{sender.name ?? t("someone")}</Message.Sender>;
	const failed = sender.kind === "subagent" && sender.outcome === "failed";
	const name = sender.kind === "agent" ? sender.title : failed ? t("quietFailed", sender.name) : sender.name;
	const Icon = sender.kind === "plugin" ? ShapesIcon : SmartToyIcon;
	return (
		<Message.Sender data-transcript-sender={sender.kind} ref={mark}>
			<Icon aria-hidden />
			{sender.kind === "subagent" && open !== undefined ? (
				<button className={styles.named} onClick={() => open(sender.conversation)} type="button">
					{name}
				</button>
			) : (
				name
			)}
		</Message.Sender>
	);
}

/** What in an answer has a press of its own. */
const PRESSED = "a, button, input, textarea, select, label, summary, img, [role], [tabindex]";

/** A finger's press on an answer shows what stands under it (Copy, Quote, the time), and a second one puts it away. */
function askFoot(event: MouseEvent): void {
	if ((event as PointerEvent).pointerType === "mouse" || !(event.target instanceof Element)) return;
	const answer = event.target.closest<HTMLElement>('[data-transcript-answer="final"]');
	const own = event.target.closest(PRESSED);
	if (answer === null || (own !== null && answer !== own && answer.contains(own))) return;
	if (getSelection()?.isCollapsed === false) return;
	answer.closest("[data-row-key]")?.toggleAttribute("data-studio-asked");
}

/** Over each run of quiet lines, how many they are: one line in their place until it is pressed. */
export function QuietRuns() {
	const { t } = useMessages(messages);
	const runs = useSyncExternalStore(onRuns, runsShown);
	const [level] = usePreference(DetailLevel);
	const quiet = !showsAll(level);
	useLayoutEffect(() => {
		setQuiet(quiet);
		document.documentElement.toggleAttribute("data-studio-quiet", quiet);
		return () => document.documentElement.removeAttribute("data-studio-quiet");
	}, [quiet]);
	useEffect(() => {
		document.addEventListener("click", askFoot);
		return () => document.removeEventListener("click", askFoot);
	}, []);
	useEffect(() => {
		// Lines a plugin draws beside any message say by this that they are there (`quiet.module.css`).
		const came = ({ animationName, target }: AnimationEvent) => {
			if (animationName.endsWith("studio-quiet-here") && target instanceof Element) watchRuns(target);
		};
		document.addEventListener("animationstart", came);
		return () => {
			document.removeEventListener("animationstart", came);
			leaveRuns();
		};
	}, []);
	return runs.map(({ key, place, count, time, shown, press }) =>
		createPortal(
			<button
				aria-expanded={shown}
				className={styles.press}
				data-studio-updates={count}
				onClick={press}
				type="button"
			>
				<ForumIcon />
				<span className={styles.words}>{t("quietUpdates", count)}</span>
				{time === "" ? null : (
					<span className={styles.time}>
						{" · "}
						{time}
					</span>
				)}
				<ExpandMoreIcon />
			</button>,
			place,
			key,
		),
	);
}
