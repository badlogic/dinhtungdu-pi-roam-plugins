// A project's conversation has no lines of what its agent did ("Ran 2 scripts"): a person sees there what they wrote, what
// Pi answers and how the work stands. The line stays while Pi is at work, as the sign of it. By Pi's own Detail level: at
// 3 and 4 the lines are there. A style by the conversations' ids, as nothing in the page says which session is one.
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useLayoutEffect } from "react";
import { Conversations } from "./contract.ts";
import { DetailLevel } from "./detail.ts";

const ALL = ["all"] as const;

/** No height rather than no row: the list finds the reader's place by where its rows stand. */
const away = (session: string) => `
:root:root [data-coding-session="${CSS.escape(session)}"]
	[data-row-key]:has([data-transcript-activity]):not(:has([data-transcript-working]), [data-reveal-entry]) {
	block-size: 0;
	padding-block: 0;
	overflow: clip;
	content-visibility: hidden;
}`;

export function StepsAway() {
	const [level] = usePreference(DetailLevel);
	const hold = useHeld(Conversations, {}, ALL);
	const all = hold.kind === "ready" ? hold.held.data.all : undefined;
	useLayoutEffect(() => {
		if (all === undefined || level >= 3) return;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(all.map(({ session }) => away(session)).join("\n"));
		document.adoptedStyleSheets.push(sheet);
		return () => {
			document.adoptedStyleSheets = document.adoptedStyleSheets.filter((one) => one !== sheet);
		};
	}, [all, level]);
	return null;
}
