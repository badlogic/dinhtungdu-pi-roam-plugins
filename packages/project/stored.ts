// A list's stored state: one value, so a task's step and what it lets begin are one write.
import { arr, nullable, obj, type Static, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { AT_ONCE, Settings, Task, TasksKind } from "./contract.ts";
import { projectPlugin } from "./plugin.ts";

const Stored = obj({
	tasks: arr(Task),
	settings: Settings,
	/** The session that hears of what needs a decision, and when everything is done. */
	lead: nullable(WorkspaceId),
	/** The tasks reminded once to say how they ended. */
	nudged: arr(WorkspaceId),
});
export type Stored = Static<typeof Stored>;

export const TasksValue = projectPlugin.thingValue(TasksKind, "tasks-state", {
	version: 1,
	schema: Stored,
	empty: { tasks: [], settings: { running: false, atOnce: AT_ONCE, lands: true }, lead: null, nudged: [] },
});
