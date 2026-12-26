// The page's part: the web tools' Settings, where Pi has a place's agent tools, and their steps in a chat.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { PublicIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { TOOLS, WebKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { NAMES } from "./names.ts";
import { SETTINGS_READ, WebMake, WebSettings } from "./settings.tsx";
import { CARDS } from "./steps.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, WebKind, {
		title: messages.message("kindTitle"),
		icon: PublicIcon,
		views: [],
		configuration: true,
		make: { component: WebMake },
		settings: { component: WebSettings, read: SETTINGS_READ },
		hiddenLine: messages.message("hiddenLine"),
	});
	for (const tool of TOOLS) toolCard(self, NAMES[tool], CARDS[tool]);
	self.contribute(Translations, messages.translations);
});
