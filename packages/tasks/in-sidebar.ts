// A project's conversation is the project: the sidebar has no row of its own for it, and shows the project as the one
// open while it is. The sidebar has no setting for either. A style hides the row, by the id it carries, and the
// project's row gets the marks Pi puts on the row of what is open, so whatever draws the sidebar (Pi, or a plugin in
// its place) draws it as any other open row: nothing is drawn here.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useHeld, usePageView } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useLayoutEffect } from "react";
import { Conversations } from "./contract.ts";

const ALL = ["all"] as const;
const rowOf = (workspace: string) => `[data-coding-row="${CSS.escape(workspace)}"]`;

export function ConversationIsTheProject() {
	const hold = useHeld(Conversations, {}, ALL);
	const all = hold.kind === "ready" ? hold.held.data.all : undefined;
	useEffect(() => {
		if (all === undefined || all.length === 0) return;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(OPEN + all.map(({ session }) => hidden(session)).join("\n"));
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
		return () => {
			document.adoptedStyleSheets = document.adoptedStyleSheets.filter((one) => one !== sheet);
		};
	}, [all]);
	const page = usePageView();
	const shown = page.kind === "app" || page.kind === "target" ? page.path.at(-1)?.workspace : undefined;
	const open = all?.find(({ session }) => session === shown)?.project;
	useLayoutEffect(() => (open === undefined ? undefined : markOpen(open)), [open]);
	return null;
}

function hidden(session: string): string {
	const row = rowOf(session);
	return `[data-coding-item]:has(${row}):not(:has([data-coding-item] ${row})) { display: none; }`;
}

/** Pi says `page` on a row that is open itself. Ours is told from it by its value, so Pi's is never taken away. */
const OURS = "true";

/** What Pi's styles give a name by `page`; the rest of the row goes by `data-active`. */
const OPEN = `
	[data-coding-row][aria-current="${OURS}"] {
		color: var(--semantic-color-text-primary);
		font-weight: var(--semantic-font-weight-ui-selected);
	}
	@media (forced-colors: active) {
		[data-coding-row][aria-current="${OURS}"] {
			outline: var(--semantic-dimension-border-width-default) solid Highlight;
		}
	}
`;

/** Marks `project`'s row as the open one, also one drawn later (a phone's sidebar as it opens), until called back. */
function markOpen(project: WorkspaceId): () => void {
	const rows = () => document.querySelectorAll(rowOf(project));
	const mark = () => {
		for (const row of rows()) {
			if (row.hasAttribute("aria-current")) continue;
			row.setAttribute("aria-current", OURS);
			row.setAttribute("data-active", "");
		}
	};
	mark();
	// Pi takes its own marks off when the project's home gives way to the conversation.
	const changed = new MutationObserver(mark);
	changed.observe(document.body, { subtree: true, childList: true, attributeFilter: ["aria-current", "data-active"] });
	return () => {
		changed.disconnect();
		for (const row of rows()) {
			if (row.getAttribute("aria-current") !== OURS) continue;
			row.removeAttribute("aria-current");
			row.removeAttribute("data-active");
		}
	};
}
