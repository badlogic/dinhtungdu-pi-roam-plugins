// A project's conversation is the project: the sidebar has no row of its own for it, and shows the project as the one
// open while it is. The sidebar has no setting for either, so a style does it, by the ids the rows carry.
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { Conversations } from "./contract.ts";

const ALL = ["all"] as const;

export function ConversationIsTheProject() {
	const hold = useHeld(Conversations, {}, ALL);
	const all = hold.kind === "ready" ? hold.held.data.all : undefined;
	useEffect(() => {
		if (all === undefined || all.length === 0) return;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(all.map(({ session, project }) => rulesOf(session, project)).join("\n"));
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
		return () => {
			document.adoptedStyleSheets = document.adoptedStyleSheets.filter((one) => one !== sheet);
		};
	}, [all]);
	return null;
}

function rulesOf(session: string, project: string): string {
	const row = `[data-coding-row="${CSS.escape(session)}"]`;
	return `
		[data-coding-item]:has(${row}):not(:has([data-coding-item] ${row})) { display: none; }
		:root:has(${row}[aria-current]) [data-coding-row="${CSS.escape(project)}"] {
			border-radius: var(--semantic-dimension-radius-large);
			background: color-mix(in oklab, currentColor 9%, transparent);
			color: var(--semantic-color-text-primary);
		}`;
}
