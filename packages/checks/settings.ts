// Whether finished work is proven by itself: the one switch, a thing of Pi's as its own settings are, so it shows in a
// project's Settings and the nearest at or above a place counts. Data only: every facet imports it.
import { admin, bool, editor, method, obj, opt, type Static, viewer } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { checksPlugin } from "./plugin.ts";

export const SETTINGS_NAME = "Proof";

export const Settings = obj({ on: bool() });
export type Settings = Static<typeof Settings>;
/** What counts where nobody chose. */
export const FIRST: Settings = { on: true };

/** Whoever may start sessions in a place may choose it, as with Pi's session defaults: people at Editor, an agent at Admin. */
export const SettingsKind = checksPlugin.thing("settings", {
	version: 1,
	make: { atLeast: { people: editor, agents: admin } },
	override: true,
	// It is about the sessions of a place: a session itself has none.
	appliesOnlyBelow: true,
	state: { settings: Settings },
	methods: { change: method(Settings) },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["settings"], atLeast: viewer },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["read", "change"],
			atLeast: { people: editor, agents: admin },
		},
	},
	input: obj({ on: opt(bool()) }),
	seed: { name: SETTINGS_NAME, input: {} },
});
