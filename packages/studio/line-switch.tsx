// The line under a phone's message box, on or off, in the menu of every session: Pi takes only an entry with fixed words
// there, so it is two of the same words, of which the one that applies shows, its icon a switch as it stands.
import type { Context } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { RailAction } from "@earendil-works/pi-roam/v1/web/coding";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useLayoutEffect } from "react";
import styles from "./chat-foot.module.css";
import { isPhone } from "./chat-foot.tsx";
import { LineShown } from "./line-shown.ts";
import { messages } from "./messages.ts";
import { studioPlugin } from "./plugin.ts";

/** What the person has chosen, for the menu; `undefined` while the page has none. */
let choice: { readonly shown: boolean; readonly set: (shown: boolean, context: Context) => Promise<void> } | undefined;

/** Keeps the person's choice known for the page's life. */
export function KeepsLine() {
	const [shown, set] = usePreference(LineShown);
	useLayoutEffect(() => {
		choice = { shown, set };
		return () => {
			choice = undefined;
		};
	}, [shown, set]);
	return null;
}

// Google Material Symbols, Apache-2.0 ("toggle_on", "toggle_off"), which Pi Roam doesn't offer plugins.
const TRACK =
	"M288-240q-100 0-170-70T48-480q0-100 70-170t170-70h384q100 0 170 70t70 170q0 100-70 170t-170 70H288Zm0-72h384q70 0 119-49t49-119q0-70-49-119t-119-49H288q-70 0-119 49t-49 119q0 70 49 119t119 49Z";
const KNOB = "m0-48q50 0 85-35t35-85q0-50-35-85t-85-35q-50 0-85 35t-35 85q0 50 35 85t85 35Z";

const drawn = (knob: string, says: "on" | "off", className?: string) => () => {
	const { t } = useMessages(messages);
	return (
		<svg
			aria-label={t(says)}
			className={className}
			fill="currentColor"
			height={20}
			role="img"
			viewBox="0 -960 960 960"
			width={20}
		>
			<path d={`${TRACK}${knob}${KNOB}`} />
		</svg>
	);
};
const SwitchOn = drawn("M672-312", "on", styles.on);
const SwitchOff = drawn("M288-312", "off");

const entry = (now: boolean): RailAction => ({
	id: studioPlugin.id(now ? "line-off" : "line-on"),
	title: messages.message("lineShown"),
	// Among plugins' other switches, between Share and Settings.
	order: 76,
	icon: now ? SwitchOn : SwitchOff,
	appliesTo: (row) =>
		isPhone() && row.kind === "workspace" && row.workspaceKind === SessionWorkspace.name && choice?.shown === now,
	run: async (_row, context) => {
		await choice?.set(!now, context);
	},
});

export const LINE_SWITCH: readonly RailAction[] = [entry(true), entry(false)];
