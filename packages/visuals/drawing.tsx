// A drawing in the agent's answer: OpenUI's whole chat library over the block's text, and the person's presses sent as
// their message.
import { type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ActionEvent, ParseResult } from "@openuidev/react-lang";
import { memo, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { messages } from "./messages.ts";
import { BuiltinActionType, openuiChatLibrary, Renderer, ThemeProvider } from "./openui/library.js";
import { type Place, usePlaces } from "./places.ts";
import { saidBy, webAddress } from "./source.ts";
import { DARK, LIGHT } from "./theme.ts";
import styles from "./visuals.module.css";

/** Every drawing on the page, each in its block. */
export function Drawings() {
	const places = usePlaces();
	const mode = useSyncExternalStore(followScheme, schemeNow);
	if (places.length === 0) return null;
	return (
		<ThemeProvider darkTheme={DARK} lightTheme={LIGHT} mode={mode}>
			{places.map((place) => createPortal(<Drawing place={place} />, place.host, String(place.key)))}
		</ThemeProvider>
	);
}

/** What was filled in, by drawing: a row scrolled out of sight is taken off the page, and comes back as it was left. */
const filled = new Map<string, Record<string, unknown>>();
const FILLED_MAX = 200;

const NO_READ = [] as const;

const Drawing = memo(function Drawing({ place }: { readonly place: Place }) {
	const { block, code, conversation, session, writing } = place;
	const { t } = useMessages(messages);
	const hold = useHeld(
		AgentConversation,
		session === undefined || conversation === ""
			? undefined
			: { session: session as SessionId, conversation: conversation as ConversationKey },
		NO_READ,
	);
	const send = hold.kind === "ready" ? hold.held.can.send : undefined;
	const action = useAction(send);
	const [refused, setRefused] = useState(false);
	const [empty, setEmpty] = useState(false);
	const drawn = useRef<HTMLDivElement>(null);
	const key = `${session}/${conversation}/${code}`;
	const [initial] = useState(() => filled.get(key));
	// Nothing came of what was written: the block shows as it is.
	// biome-ignore lint/correctness/useExhaustiveDependencies: looked at again as the code changes.
	useLayoutEffect(() => {
		const nothing = drawn.current?.textContent === "" && drawn.current.querySelector("svg, input, textarea") === null;
		block.dataset.tungVisual = !writing && (empty || nothing) ? "failed" : "drawn";
	}, [block, code, empty, writing]);
	const press = (event: ActionEvent) => {
		if (event.type === BuiltinActionType.OpenUrl) {
			const url = webAddress(event.params?.url);
			if (url !== undefined) window.open(url, "_blank", "noopener,noreferrer");
			return;
		}
		if (event.type !== BuiltinActionType.ContinueConversation || action.pending) return;
		setRefused(send === undefined);
		if (send === undefined) return;
		const form = event.formName === undefined ? undefined : event.formState?.[event.formName];
		const text = saidBy(event.humanFriendlyMessage, form);
		void action.run((ctx) => send.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx));
	};
	return (
		<div className={styles.drawing} data-tung-drawing={writing ? "writing" : "done"} ref={drawn}>
			<Renderer
				isStreaming={writing}
				library={openuiChatLibrary}
				onAction={press}
				// What it couldn't draw it leaves out; with nothing left the source shows.
				onError={() => {}}
				onParseResult={(result: ParseResult | null) => setEmpty(result?.root == null)}
				onStateUpdate={(state) => {
					filled.delete(key);
					filled.set(key, state);
					if (filled.size > FILLED_MAX) filled.delete(filled.keys().next().value as string);
				}}
				response={code}
				{...(initial === undefined ? {} : { initialState: initial })}
			/>
			<ErrorLine text={refused ? t("cannotSend") : action.error} />
		</div>
	);
});

const dark = () => matchMedia("(prefers-color-scheme: dark)");

/** The page's light or dark: the person's theme, else the device's. */
function schemeNow(): "light" | "dark" {
	const chosen = document.documentElement.dataset.colorScheme;
	return chosen === "dark" || (chosen !== "light" && dark().matches) ? "dark" : "light";
}

function followScheme(changed: () => void): () => void {
	const device = dark();
	device.addEventListener("change", changed);
	const root = new MutationObserver(changed);
	root.observe(document.documentElement, { attributes: true, attributeFilter: ["data-color-scheme"] });
	return () => {
		device.removeEventListener("change", changed);
		root.disconnect();
	};
}
