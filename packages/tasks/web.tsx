// A project's work on the page: the project's home, the live cards in its conversation, and the texts.
import { agentTool, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { pageHold, TaskAltIcon, thingPage, workspaceView } from "@earendil-works/pi-roam/v1/web";
import { CodingRailActions } from "@earendil-works/pi-roam/v1/web/coding";
import { composerPart, entryRenderer, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { DidEntry, GivenEntry, HomeView, NewsEntry, TasksKind, ToldEntry, WokeEntry } from "./contract.ts";
import { DidSaid } from "./did.tsx";
import { HOME_READ, HomeScreen } from "./home-screen.tsx";
import { ConversationIsTheProject, OPEN_CONVERSATION } from "./in-sidebar.ts";
import { messages } from "./messages.ts";
import { tasksPlugin } from "./plugin.ts";
import { GivenSaid, NewsSaid, startCard, ToldSaid, WaitingHere, WokeSaid } from "./said-here.tsx";
import { StepsAway } from "./steps-away.ts";

export default defineFacet((_host, self) => {
	workspaceView(self, {
		id: HomeView,
		title: messages.message("home"),
		component: HomeScreen,
		read: HOME_READ,
		kinds: [Project],
	});
	// The project keeps it for its home: no row and no page of its own.
	thingPage(self, TasksKind, {
		title: messages.message("work"),
		icon: TaskAltIcon,
		views: [],
		configuration: true,
	});
	for (const tool of ["start", "take"]) toolCard(self, agentTool(TasksKind.name, tool), startCard);
	entryRenderer(self, GivenEntry, GivenSaid);
	entryRenderer(self, NewsEntry, NewsSaid);
	entryRenderer(self, DidEntry, DidSaid);
	entryRenderer(self, WokeEntry, WokeSaid);
	entryRenderer(self, ToldEntry, ToldSaid);
	composerPart(self, { slot: "footer", part: tasksPlugin.id("waiting"), component: WaitingHere });
	pageHold(self, ConversationIsTheProject);
	pageHold(self, StepsAway);
	self.contribute(CodingRailActions, [OPEN_CONVERSATION]);
	self.contribute(Translations, messages.translations);
});
