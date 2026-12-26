// A project's work on the page: the project's home, the live cards in its conversation, and the texts.
import { agentTool, collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import {
	Components,
	pageHold,
	requestForm,
	TaskAltIcon,
	thingPage,
	workspaceView,
} from "@earendil-works/pi-roam/v1/web";
import { CodingRailActions, CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { composerPart, entryRenderer, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { HomeView, TasksKind } from "./contract.ts";
import { DecisionForm, DecisionWords } from "./decision.tsx";
import { DidSaid } from "./did.tsx";
import { DecidedEntry, DidEntry, GivenEntry, NewsEntry, ToldEntry, WokeEntry } from "./entries.ts";
import { HOME_READ, HomeScreen } from "./home-screen.tsx";
import { ConversationIsTheProject, OPEN_CONVERSATION, PROJECT_IS_OPEN } from "./in-sidebar.ts";
import { messages } from "./messages.ts";
import { ON_PIS_HOME } from "./on-pis-home.tsx";
import { tasksPlugin } from "./plugin.ts";
import { QuietSteps } from "./quiet-steps.tsx";
import { DecisionRequest } from "./request.ts";
import {
	DecidedSaid,
	GivenSaid,
	NewsSaid,
	needCard,
	showCard,
	startCard,
	ToldSaid,
	WaitingHere,
	WokeSaid,
} from "./said-here.tsx";
import { WORK_SETTINGS } from "./settings.tsx";
import { FinishedThreads } from "./thread.ts";

export default defineFacet((_host, self) => {
	workspaceView(self, {
		id: HomeView,
		title: messages.message("home"),
		component: HomeScreen,
		read: HOME_READ,
		kinds: [Project],
	});
	// The project's home shows it: no page of its own but its settings.
	thingPage(self, TasksKind, {
		title: messages.message("work"),
		icon: TaskAltIcon,
		views: [],
		configuration: true,
		settings: WORK_SETTINGS,
	});
	for (const tool of ["start", "take"]) toolCard(self, agentTool(TasksKind.name, tool), startCard);
	toolCard(self, agentTool(TasksKind.name, "need"), needCard);
	toolCard(self, agentTool(TasksKind.name, "show"), showCard);
	requestForm(self, DecisionRequest, DecisionForm, {
		icon: TaskAltIcon,
		title: messages.message("decision"),
		description: DecisionWords,
		keepDraft: true,
	});
	entryRenderer(self, DecidedEntry, DecidedSaid);
	entryRenderer(self, GivenEntry, GivenSaid);
	entryRenderer(self, NewsEntry, NewsSaid);
	entryRenderer(self, DidEntry, DidSaid);
	entryRenderer(self, WokeEntry, WokeSaid);
	entryRenderer(self, ToldEntry, ToldSaid);
	composerPart(self, { slot: "footer", part: tasksPlugin.id("waiting"), component: WaitingHere });
	composerPart(self, { slot: "attach", part: tasksPlugin.id("quiet-steps"), component: QuietSteps });
	pageHold(self, ConversationIsTheProject);
	pageHold(self, FinishedThreads);
	collect(self, Components, [ON_PIS_HOME]);
	self.contribute(CodingRailActions, [OPEN_CONVERSATION]);
	self.contribute(CodingRailSections, [PROJECT_IS_OPEN]);
	self.contribute(Translations, messages.translations);
});
