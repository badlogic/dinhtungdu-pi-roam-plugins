// The checks on the page: the mark in every session's message box, the pane beside the conversation, and what of them
// shows in it.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, TaskAltIcon } from "@earendil-works/pi-roam/v1/web";
import {
	composerPart,
	entryRenderer,
	SessionParts,
	sidePart,
	toolCard,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { SaidEntry } from "./contract.ts";
import { proposeCard, runCard, SaidHere } from "./here.tsx";
import { ChecksMark, ChecksPane } from "./mark.tsx";
import { messages } from "./messages.ts";
import { ChecksScreen } from "./pane.tsx";
import { PILLS } from "./pill.ts";
import { offered } from "./pills.web.ts";
import { checksPlugin } from "./plugin.ts";
import { PROPOSE, RUN } from "./tools.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "controls", part: checksPlugin.id("mark"), component: ChecksMark });
	self.contribute(SessionParts, [
		sidePart({
			token: ChecksPane,
			title: messages.message("checks"),
			icon: TaskAltIcon,
			component: ChecksScreen,
		}),
	]);
	toolCard(self, PROPOSE, proposeCard);
	toolCard(self, RUN, runCard);
	entryRenderer(self, SaidEntry, SaidHere);
	collect(self, Components, offered(PILLS));
	self.contribute(Translations, messages.translations);
});
