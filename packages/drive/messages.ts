// The texts people read.
import { drivePlugin } from "./plugin.ts";

export const messages = drivePlugin.messages({
	en: {
		kindTitle: "Use an app",
		note: "Agents start the project's app in a throwaway copy, with made-up data, and use it as a person does.",
		hidden: "Disabled here: agents here and below start and use no apps.",
		find: "Find out how the project starts",
		start: "Start its app",
		use: "Press, type and look",
		stop: "End it and keep the film",
	},
});
