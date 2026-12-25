// The project's tasks on the page: the list's view, and the texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { Recommended, TaskAltIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { TasksKind, TasksView } from "./contract.ts";
import { messages } from "./messages.ts";
import { OpenTasks } from "./open-tasks.tsx";
import { projectPlugin } from "./plugin.ts";
import { TASKS_READ, TasksScreen } from "./tasks-screen.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, TasksKind, {
		title: messages.message("tasks"),
		icon: TaskAltIcon,
		views: [
			{ id: TasksView, title: messages.message("tasks"), area: "main", component: TasksScreen, read: TASKS_READ },
		],
	});
	composerPart(self, { slot: "below", part: projectPlugin.id("open"), component: OpenTasks });
	self.contribute(Recommended, [{ place: Project, kinds: [TasksKind] }]);
	self.contribute(Translations, messages.translations);
});
