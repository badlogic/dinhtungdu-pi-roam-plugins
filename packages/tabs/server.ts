// The person's tabs, and the lists the Library and the status read.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveSelections } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { AllProjects, AllSpaces, BusySessions, TabsPreference } from "./model.ts";

export default defineFacet((host, self) => {
	self.contribute(Preferences, [TabsPreference]);
	serveSelections(host, [BusySessions, AllProjects, AllSpaces]);
});
