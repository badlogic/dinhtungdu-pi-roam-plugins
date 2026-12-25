// A project's conversation is the project: the sidebar has no row of its own for it, and shows the project as the one
// open while it is. The sidebar has no setting for either. A style hides the row, by the id it carries, and the
// project's row gets the marks Pi puts on the row of what is open, so whatever draws the sidebar (Pi, or a plugin in
// its place) draws it as any other open row: nothing is drawn here. Where a person pinned the conversation it keeps its
// row, which is then the open one alone. A press on the project's row opens the project's page; a hold on it, or an entry
// of its menu, the conversation.
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ChatBubbleIcon, useHeld, useLinks, usePageView } from "@earendil-works/pi-roam/v1/web";
import type { RailAction } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect, useLayoutEffect } from "react";
import { Conversations } from "./contract.ts";
import { followHolds, HOLD_STYLE } from "./hold.ts";
import { messages } from "./messages.ts";
import { tasksPlugin } from "./plugin.ts";

const ALL = ["all"] as const;
/** Told on the document once a style took rows out of the sidebar or gave them back: Studio's slim column looks again. A
 * copy of `RELISTED` in packages/studio/listed.ts, held to it by that package's `test/contracts.test.ts`. */
const RELISTED = "tung-sidebar-relisted";
const rowOf = (workspace: string) => `[data-coding-row="${CSS.escape(workspace)}"]`;

/** Each project's conversation, for a hold and the menu; empty until it is known. */
let conversations: ReadonlyMap<string, SessionId> = new Map();

/** For the keyboard, a screen reader, and whoever looks in the menu. Under Pin, over what the row opens in. */
export const OPEN_CONVERSATION: RailAction = {
	id: tasksPlugin.id("open-conversation"),
	title: messages.message("conversation"),
	order: 5,
	icon: ChatBubbleIcon,
	appliesTo: (row) => row.kind === "workspace" && conversations.has(row.workspace),
	run: async (row, _ctx, links) => {
		const session = conversations.get(row.workspace);
		if (session !== undefined) links.open(pageOf(session));
	},
};

const pageOf = (session: SessionId) => ({ kind: "workspace", workspace: session as string as WorkspaceId }) as const;

export function ConversationIsTheProject() {
	const hold = useHeld(Conversations, {}, ALL);
	const all = hold.kind === "ready" ? hold.held.data.all : undefined;
	useEffect(() => {
		if (all === undefined || all.length === 0) return;
		conversations = new Map(all.map(({ session, project }) => [project, session]));
		const undo = adopted(OPEN + all.map(({ session }) => hidden(session)).join("\n"));
		document.dispatchEvent(new Event(RELISTED));
		return () => {
			conversations = new Map();
			undo();
			document.dispatchEvent(new Event(RELISTED));
		};
	}, [all]);
	const links = useLinks();
	useEffect(() => adopted(HOLD_STYLE), []);
	useEffect(
		() =>
			followHolds((project, row) => {
				const session = conversations.get(project);
				// With no conversation yet it is as a press.
				if (session === undefined) row.click();
				else links.open(pageOf(session));
			}),
		[links],
	);
	const page = usePageView();
	const shown = page.kind === "app" || page.kind === "target" ? page.path.at(-1)?.workspace : undefined;
	const open = all?.find(({ session }) => session === shown);
	useLayoutEffect(() => (open === undefined ? undefined : markOpen(open.project, open.session)), [open]);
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

/** Out of the tree. A pinned row stands in no such item, so it stays. */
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
function markOpen(project: string, conversation: string): () => void {
	const rows = () => document.querySelectorAll(rowOf(project));
	const unmark = () => {
		for (const row of rows()) {
			if (row.getAttribute("aria-current") !== OURS) continue;
			row.removeAttribute("aria-current");
			row.removeAttribute("data-active");
		}
	};
	const mark = () => {
		if (document.querySelector(`[data-coding-pinned] ${rowOf(conversation)}`) !== null) return unmark();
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
		unmark();
	};
}
