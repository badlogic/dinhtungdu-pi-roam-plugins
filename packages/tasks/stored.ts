// A project's stored work: one value, so a piece's step and what it lets begin are one write.
import { arr, int, nullable, obj, type Static, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { AT_ONCE, Settings, Task, TasksKind } from "./contract.ts";
import { tasksPlugin } from "./plugin.ts";

const Stored = obj({
	tasks: arr(Task),
	settings: Settings,
	/** The project's conversation: it hears how its pieces go. */
	conversation: nullable(WorkspaceId),
	/** The pieces whose news the conversation has yet to hear. */
	unheard: arr(int()),
	/** The sessions reminded once to say how it went. */
	nudged: arr(WorkspaceId),
});
export type Stored = Static<typeof Stored>;

type V1 = {
	readonly tasks: readonly (Omit<Task, "options" | "state" | "worked" | "said"> & {
		readonly state: "waiting" | "working" | "needs" | "review" | "done";
	})[];
	readonly settings: { readonly running: boolean; readonly atOnce: number; readonly lands: boolean };
	readonly nudged: readonly WorkspaceId[];
};

/** A list of version 1: what hadn't begun there was started by hand, so it waits for a yes here. */
export const fromV1 = ({ tasks, settings, nudged }: V1): Stored => ({
	tasks: tasks.map((task) => ({
		...task,
		after: [...task.after],
		options: [],
		worked: 0,
		said: [],
		state:
			task.state === "waiting"
				? "proposed"
				: task.state === "needs" && task.note === "It was stopped."
					? "stopped"
					: task.state,
	})),
	settings: { atOnce: settings.atOnce, lands: settings.lands, asks: true, rules: "" },
	conversation: null,
	unheard: [],
	nudged: [...nudged],
});

type V2 = Omit<Stored, "tasks"> & { readonly tasks: readonly Omit<Task, "worked" | "said">[] };

/** Work of version 2: how long it took so far isn't known. */
export const fromV2 = (old: V2): Stored => fromV3({ ...old, tasks: old.tasks.map((task) => ({ ...task, worked: 0 })) });

type V3 = Omit<Stored, "tasks"> & { readonly tasks: readonly Omit<Task, "said">[] };

export const fromV3 = (old: V3): Stored => ({ ...old, tasks: old.tasks.map((task) => ({ ...task, said: [] })) });

export const TasksValue = tasksPlugin.thingValue(TasksKind, "tasks-state", {
	version: 4,
	schema: Stored,
	empty: {
		tasks: [],
		settings: { atOnce: AT_ONCE, lands: true, asks: true, rules: "" },
		conversation: null,
		unheard: [],
		nudged: [],
	},
	migrate: (old, from) =>
		from === 1
			? fromV1(old as unknown as V1)
			: from === 2
				? fromV2(old as unknown as V2)
				: fromV3(old as unknown as V3),
});
