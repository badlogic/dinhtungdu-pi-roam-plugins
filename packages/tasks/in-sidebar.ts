// The project's conversation is the first row under its project in the sidebar, whatever was used last. Pi sorts the
// sessions there itself and takes no word on it, so a style puts the row first, by the ids the rows carry.
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { Conversations } from "./contract.ts";

const ALL = ["all"] as const;

/** Told on the document once the sidebar's rows stand in another order: Studio's slim column asks for theirs again. */
const REORDERED = "tung-sidebar-reordered";

export function ConversationFirst() {
	const hold = useHeld(Conversations, {}, ALL);
	const all = hold.kind === "ready" ? hold.held.data.all : undefined;
	useEffect(() => {
		if (all === undefined || all.length === 0) return;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(all.map(({ session, project }) => firstOf(session, project)).join("\n"));
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
		document.dispatchEvent(new Event(REORDERED));
		return () => {
			document.adoptedStyleSheets = document.adoptedStyleSheets.filter((one) => one !== sheet);
			document.dispatchEvent(new Event(REORDERED));
		};
	}, [all]);
	return null;
}

/** Under its project alone: where a person pinned it, it stands as they have it. */
function firstOf(session: string, project: string): string {
	const list = `[data-coding-item="${CSS.escape(project)}"] ul`;
	const item = `> [data-coding-item="${CSS.escape(session)}"]`;
	// The Tab key and a screen reader follow what is seen, in a browser that knows `reading-flow`.
	return `
		${list} ${item} { order: -1; }
		${list}:has(${item}) { reading-flow: flex-visual; }`;
}
