// The tabs on the page: the dock and the status on every page, the Library app, and "Add to tabs" in the sidebar's menus.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { appView, pageHold, ShapesIcon } from "@earendil-works/pi-roam/v1/web";
import { CodingRailActions } from "@earendil-works/pi-roam/v1/web/coding";
import { Dock } from "./dock.tsx";
import { LibraryView, libraryRoute } from "./library.tsx";
import { messages } from "./messages.ts";
import { LibraryApp, tabsPlugin } from "./plugin.ts";
import { askFor } from "./state.ts";
import { Status } from "./status.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	appView(self, {
		id: LibraryApp,
		title: messages.message("library"),
		icon: ShapesIcon,
		component: LibraryView,
		route: libraryRoute,
	});
	pageHold(self, Dock);
	pageHold(self, Status);
	self.contribute(CodingRailActions, [
		{
			id: tabsPlugin.id("add"),
			title: messages.message("addToTabs"),
			icon: ShapesIcon,
			order: 75,
			appliesTo: (row) =>
				row.kind === "thing" || (row.workspaceKind !== SessionWorkspace.name && row.path.length > 1),
			run: async (row) => {
				askFor(
					row.kind === "thing"
						? { kind: "thing", workspace: row.workspace, thing: row.thing }
						: { kind: "place", workspace: row.workspace },
				);
			},
		},
	]);
});
