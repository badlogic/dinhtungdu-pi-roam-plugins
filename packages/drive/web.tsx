// Driving on the page: its tools' switches in Settings, and their texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { AppsIcon, CheckRow } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { AppTools, SWITCHES } from "./contract.ts";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	switchesPage(self, AppTools, {
		makeRow: CheckRow,
		title: messages.message("kindTitle"),
		icon: AppsIcon,
		switches: SWITCHES,
		note: messages.message("note"),
		hiddenLine: messages.message("hidden"),
		labels: {
			find: { label: messages.message("find") },
			start: { label: messages.message("start") },
			use: { label: messages.message("use") },
			stop: { label: messages.message("stop") },
		},
	});
});
