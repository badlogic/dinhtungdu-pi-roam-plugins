// The automations on the page: the app with all of them, one by itself, a run's message, and the texts.
import { agentTool, collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, Components, thingPage } from "@earendil-works/pi-roam/v1/web";
import { homePart } from "@earendil-works/pi-roam/v1/web/home";
import { entryRenderer, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { AutomationScreen, AutomationsAppView, VIEW_READ } from "./app.tsx";
import { AutomationKind, AutomationsApp, AutomationView, FailedEntry, SaidEntry } from "./contract.ts";
import { AutomationSettings, MakeAutomation, SETTINGS_READ } from "./form.tsx";
import { HOME_TILE } from "./home-tile.tsx";
import { ClockIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { ON_HOME } from "./on-home.tsx";
import { PILLS } from "./pill.ts";
import { offered } from "./pills.web.ts";
import { NOTHING_NEW } from "./said.ts";
import { nothingNewCard, RunFailed, RunSaid } from "./said-here.tsx";

export default defineFacet((_host, self) => {
	appView(self, {
		id: AutomationsApp,
		title: messages.message("app"),
		icon: ClockIcon,
		component: AutomationsAppView,
	});
	thingPage(self, AutomationKind, {
		title: messages.message("automation"),
		icon: ClockIcon,
		views: [
			{
				id: AutomationView,
				title: messages.message("automation"),
				area: "main",
				component: AutomationScreen,
				read: VIEW_READ,
			},
		],
		make: { component: MakeAutomation },
		settings: { component: AutomationSettings, read: SETTINGS_READ },
	});
	homePart(self, HOME_TILE);
	collect(self, Components, [ON_HOME]);
	entryRenderer(self, SaidEntry, RunSaid);
	entryRenderer(self, FailedEntry, RunFailed);
	toolCard(self, agentTool(AutomationKind.name, NOTHING_NEW), nothingNewCard);
	collect(self, Components, offered(PILLS));
	self.contribute(Translations, messages.translations);
});
