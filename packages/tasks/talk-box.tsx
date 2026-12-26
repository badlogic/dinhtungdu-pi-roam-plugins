// The project's one conversation as its home has it: what was said there last, which opens it, and Pi's own message field
// for that session, with all it does there. What the person writes in it goes to the conversation, which opens then.
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ChevronRightIcon,
	type ConversationView,
	ErrorLine,
	useHeld,
	useLinks,
	useMe,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { SessionComposer, type SessionComposerHandle, WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	type ReactNode,
	type Ref,
	type RefObject,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useMemo,
	useRef,
} from "react";
import { doingOf, lastSaid } from "./doing.ts";
import { useDoingWords } from "./doing-line.tsx";
import { messages } from "./messages.ts";
import { OnHome } from "./on-home.ts";
import { isByItself, wordsBy } from "./words-by.ts";
import styles from "./work.module.css";

const MAIN = ["main"] as const;

type Placed = { readonly session: WorkspaceId; readonly composer: Ref<SessionComposerHandle> };

/** `instead`: what is there once the conversation is in the Archive or deleted, for whoever may begin another. */
export function TalkBox({ session, composer, instead }: Placed & { readonly instead: ReactNode }) {
	const { t } = useMessages(messages);
	const agent = useSessionAgent(sessionOf(session), MAIN);
	if (agent.kind === "failed") return <ErrorLine text={agent.error} />;
	if (agent.kind === "unavailable") return instead ?? <p className={styles.noBox}>{agent.why ?? t("noBox")}</p>;
	const main = agent.kind === "ready" ? agent.held.data.main : null;
	return main === null ? (
		<div className={styles.box} data-tung-box="" />
	) : (
		<Box composer={composer} conversation={main} session={session} />
	);
}

const VIEW = ["view"] as const;

function Box({ session, conversation, composer }: Placed & { readonly conversation: ConversationKey }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const words = useDoingWords();
	const feed = useHeld(AgentConversation, { session: sessionOf(session), conversation }, VIEW);
	const view = feed.kind === "ready" ? feed.held.data.view : null;
	const now = useMemo(() => doingOf(view), [view]);
	const last = useMemo(() => lastSaid(view), [view]);
	const begun = ((view as Partial<ConversationView> | null)?.entries ?? []).length > 0;
	const working = begun && now?.kind !== "said" && !isByItself(view);
	const said = working ? words(now) : now?.kind === "said" ? now.text : last;
	const box = useRef<HTMLDivElement>(null);
	const link = useRef<HTMLAnchorElement>(null);
	useLaidOver(box, link);
	const page = { kind: "workspace", workspace: session } as const;
	const used = useOwnWords(view, () => links.open(page));
	return (
		// What was written in it is told from what the same person writes elsewhere by its having been used: a field has the focus as a page opens.
		<div
			className={styles.box}
			data-tung-box=""
			onInputCapture={used}
			onKeyDownCapture={used}
			onPointerDownCapture={used}
			ref={box}
		>
			<OnHome value={true}>
				<SessionComposer conversation={conversation} ref={composer} session={sessionOf(session)} />
			</OnHome>
			<a
				aria-label={t("openConversation", said)}
				className={styles.last}
				data-tung-conversation=""
				href={links.href(page)}
				ref={link}
			>
				{working ? <WorkingMark working /> : null}
				<span className={styles.lastWords}>{view !== null && !begun ? t("nothingSaid") : said}</span>
				<ChevronRightIcon />
			</a>
			{feed.kind === "ready" && feed.held.can.send === undefined ? (
				<p className={styles.noBox}>{t("noBox")}</p>
			) : null}
		</div>
	);
}

/** Calls `written` once something the reader wrote here is in the conversation; answers what notes that this is used. */
function useOwnWords(view: unknown, written: () => void): () => void {
	const me = useMe();
	const person = me?.kind === "person" ? me.person : undefined;
	const used = useRef(false);
	const before = useRef<ReadonlySet<string> | undefined>(undefined);
	const changed = useEffectEvent((now: ReadonlySet<string>) => {
		const known = before.current;
		before.current = now;
		if (known !== undefined && used.current && [...now].some((one) => !known.has(one))) written();
	});
	useEffect(() => {
		if (view !== null && person !== undefined) changed(wordsBy(view, person));
	}, [view, person]);
	return () => {
		used.current = true;
	};
}

/**
 * Has the last words lie in the field's own frame, over the room the field makes for them: the field is Pi's, and has no
 * place for them. Where the reader has no field they are a row of their own.
 */
function useLaidOver(box: RefObject<HTMLElement | null>, link: RefObject<HTMLElement | null>): void {
	useLayoutEffect(() => {
		const [around, at] = [box.current, link.current];
		if (around === null || at === null) return;
		const fit = () => {
			const field = around.querySelector<HTMLElement>("[data-composer-field]");
			around.toggleAttribute("data-tung-field", field !== null);
			if (field === null) return;
			// Its frame also moves without a change of its size: a notice comes over it.
			resized.observe(field.parentElement ?? field);
			const [outer, frame] = [around.getBoundingClientRect(), field.getBoundingClientRect()];
			around.style.setProperty("--tung-field-top", `${frame.top - outer.top}px`);
			around.style.setProperty("--tung-field-left", `${frame.left - outer.left}px`);
			around.style.setProperty("--tung-field-wide", `${frame.width}px`);
			const message = field.querySelector("[data-message]");
			if (message !== null) {
				const words =
					message.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(message).paddingInlineStart);
				at.style.setProperty("--tung-words", `${words - frame.left}px`);
			}
			// The chevron over the arrow that sends, wherever the look in use has that.
			const send = around.querySelector("[data-composer-send]")?.getBoundingClientRect();
			if (send === undefined || send.width === 0) return;
			at.style.setProperty("--tung-send", `${Math.abs(frame.right - (send.left + send.right) / 2)}px`);
		};
		const resized = new ResizeObserver(fit);
		resized.observe(around);
		fit();
		return () => resized.disconnect();
	}, [box, link]);
}
