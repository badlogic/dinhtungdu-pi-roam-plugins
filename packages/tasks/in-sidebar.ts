// The project's conversation is the first row under its project in the sidebar, whatever was used last. Pi sorts the
// sessions there itself and takes no word on it, so a style puts the row first, by the ids the rows carry. The
// conversation has its project's name (naming.ts), which stands right over it there: the row says what it is instead.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useHeld, useMessages, useTargetNames } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo } from "react";
import { Conversations } from "./contract.ts";
import { messages } from "./messages.ts";

const ALL = ["all"] as const;

/** Told on the document once the sidebar's rows stand in another order: Studio's slim column asks for theirs again. */
const REORDERED = "tung-sidebar-reordered";

export function ConversationFirst() {
	const hold = useHeld(Conversations, {}, ALL);
	const all = hold.kind === "ready" ? hold.held.data.all : undefined;
	const { t } = useMessages(messages);
	const label = t("conversation");
	const both = useMemo(
		() => (all ?? []).flatMap(({ session, project }) => [session as string as WorkspaceId, project]),
		[all],
	);
	const { workspaces } = useTargetNames({ workspaces: both });
	/** The conversations called as their project is, by their ids. */
	const same = (all ?? [])
		.filter(({ session, project }) => {
			const name = workspaces.get(session as string as WorkspaceId)?.name;
			return name !== undefined && name === workspaces.get(project)?.name;
		})
		.map(({ session, project }) => saysWhat(session, project, label))
		.join("\n");
	useEffect(() => adopted(same), [same]);
	useEffect(() => {
		if (all === undefined || all.length === 0) return;
		const undo = adopted(all.map(({ session, project }) => firstOf(session, project)).join("\n"));
		document.dispatchEvent(new Event(REORDERED));
		return () => {
			undo();
			document.dispatchEvent(new Event(REORDERED));
		};
	}, [all]);
	return null;
}

/** Has the page take the style `rules`, until called back. */
function adopted(rules: string): () => void {
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(rules);
	document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
	return () => {
		document.adoptedStyleSheets = document.adoptedStyleSheets.filter((one) => one !== sheet);
	};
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

/** The row's one line is `label`; the name is the line after it, which its box has no room for. */
function saysWhat(session: string, project: string, label: string): string {
	const name = `[data-coding-item="${CSS.escape(project)}"] [data-coding-row="${CSS.escape(session)}"] [data-coding-row-name]`;
	const text = JSON.stringify(label);
	return `
		${name} { block-size: 1lh; }
		${name}::before { content: ${text} / ${text}; display: block; }`;
}
