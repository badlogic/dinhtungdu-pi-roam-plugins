// A project's stored work: one value, so a piece's step and what it lets begin are one write.
import { arr, bool, int, nullable, obj, type Static, str, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { AT_ONCE, Settings, Task, TasksKind } from "./contract.ts";
import { tasksPlugin } from "./plugin.ts";

/** A finished piece's session: `at` when its piece was done, `since` when it was first left alone, `put`: it was archived. */
export const Away = obj({ session: WorkspaceId, at: int(), since: int(), put: bool() });
export type Away = Static<typeof Away>;

/** A session of the project: its name, where it is, and when something last happened in it, as it was last noted. */
export const Known = obj({ session: WorkspaceId, name: str(), parent: WorkspaceId, at: int() });
export type Known = Static<typeof Known>;

const Stored = obj({
	tasks: arr(Task),
	settings: Settings,
	/** The project's conversation: it hears how its pieces go. */
	conversation: nullable(WorkspaceId),
	/** The pieces whose news the conversation has yet to hear. */
	unheard: arr(int()),
	/** The sessions reminded once to say how it went. */
	nudged: arr(WorkspaceId),
	/** The conversation manages the project's sessions on its own, unless an Admin says no. */
	trusted: bool(),
	/** Finished pieces' sessions on their way to the Archive (`rules.ts`, `tidying`). */
	away: arr(Away),
	/** The project's sessions as last seen: Pi shows its Archive to people alone, so this is how one in it is known. */
	known: arr(Known),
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
	settings: { atOnce: settings.atOnce, lands: settings.lands, asks: true, rules: "", archives: true },
	conversation: null,
	unheard: [],
	nudged: [...nudged],
	trusted: true,
	away: [],
	known: [],
});

type V2 = Omit<V4, "tasks"> & { readonly tasks: readonly Omit<Task, "worked" | "said">[] };

/** Work of version 2: how long it took so far isn't known. */
export const fromV2 = (old: V2): Stored => fromV3({ ...old, tasks: old.tasks.map((task) => ({ ...task, worked: 0 })) });

type V3 = Omit<V4, "tasks"> & { readonly tasks: readonly Omit<Task, "said">[] };

export const fromV3 = (old: V3): Stored => fromV4({ ...old, tasks: old.tasks.map((task) => ({ ...task, said: [] })) });

type V4 = Omit<Stored, "settings" | "trusted" | "away" | "known"> & { readonly settings: Omit<Settings, "archives"> };

/** Work of version 4: the conversation is trusted and what is finished is put away, with nothing to press. */
export const fromV4 = (old: V4): Stored => ({
	...old,
	settings: { ...old.settings, archives: true },
	trusted: true,
	away: [],
	known: [],
});

export const TasksValue = tasksPlugin.thingValue(TasksKind, "tasks-state", {
	version: 5,
	schema: Stored,
	empty: {
		tasks: [],
		settings: { atOnce: AT_ONCE, lands: true, asks: true, rules: "", archives: true },
		conversation: null,
		unheard: [],
		nudged: [],
		trusted: true,
		away: [],
		known: [],
	},
	migrate: (old, from) =>
		from === 1
			? fromV1(old as unknown as V1)
			: from === 2
				? fromV2(old as unknown as V2)
				: from === 3
					? fromV3(old as unknown as V3)
					: fromV4(old as unknown as V4),
});
