// The provider on the page: in "+ New, Model provider", and its Settings. Its models are in Pi's own picker.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { NeurologyIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { ClaudeProvider } from "./contract.ts";
import { MakeClaude } from "./make.tsx";
import { messages } from "./messages.ts";
import { ClaudeSettings, ClaudeStatus, SETTINGS_READ, STATUS_READ } from "./settings.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, ClaudeProvider, {
		title: messages.message("title"),
		icon: NeurologyIcon,
		views: [],
		configuration: true,
		make: { component: MakeClaude },
		status: { component: ClaudeStatus, read: STATUS_READ },
		settings: { component: ClaudeSettings, read: SETTINGS_READ },
	});
	self.contribute(Translations, messages.translations);
});
