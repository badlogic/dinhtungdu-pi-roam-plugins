// The proof on the page: the mark in every session's message box, the pane beside the conversation, and what of them
// shows in it.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, TaskAltIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import {
	composerPart,
	entryRenderer,
	SessionParts,
	sidePart,
	toolCard,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { SaidEntry, TriedEntry } from "./contract.ts";
import { pointsCard, proposeCard, proveCard, runCard, SaidHere, TriedHere } from "./here.tsx";
import { ChecksMark, ChecksPane } from "./mark.tsx";
import { messages } from "./messages.ts";
import { ChecksScreen } from "./pane.tsx";
import { PILLS } from "./pill.ts";
import { offered } from "./pills.web.ts";
import { checksPlugin } from "./plugin.ts";
import { SettingsKind } from "./settings.ts";
import { SETTINGS_READ, SettingsMake, SettingsPart } from "./settings-part.tsx";
import { POINTS, PROPOSE, PROVE, RUN } from "./tools.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "controls", part: checksPlugin.id("mark"), component: ChecksMark });
	self.contribute(SessionParts, [
		sidePart({
			token: ChecksPane,
			title: messages.message("proof"),
			icon: TaskAltIcon,
			component: ChecksScreen,
		}),
	]);
	toolCard(self, PROPOSE, proposeCard);
	toolCard(self, RUN, runCard);
	toolCard(self, POINTS, pointsCard);
	toolCard(self, PROVE, proveCard);
	entryRenderer(self, SaidEntry, SaidHere);
	entryRenderer(self, TriedEntry, TriedHere);
	thingPage(self, SettingsKind, {
		title: messages.message("settings"),
		icon: TaskAltIcon,
		views: [],
		configuration: true,
		make: { component: SettingsMake },
		settings: { component: SettingsPart, read: SETTINGS_READ },
		hiddenLine: messages.message("hiddenLine"),
	});
	collect(self, Components, offered(PILLS));
	self.contribute(Translations, messages.translations);
});
