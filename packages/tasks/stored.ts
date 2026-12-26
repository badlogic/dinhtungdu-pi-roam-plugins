// A project's stored work: one value, so a piece's step and what it lets begin are one write.
import { arr, bool, int, nullable, obj, oneOf, type Static, str, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { TasksKind } from "./contract.ts";
import { UNANSWERED } from "./decisions.ts";
import { tasksPlugin } from "./plugin.ts";
import { filesOf, type PictureV8, fromV8 as pictureFromV8 } from "./proof.ts";
import { FRESH } from "./rules.ts";
import { Decision, Later, Look, type Picture, Settings, Task } from "./shapes.ts";

/** A finished piece's session: `at` when its piece was done, `since` when it was first left alone, `put`: it was archived. */
export const Away = obj({ session: WorkspaceId, at: int(), since: int(), put: bool() });
export type Away = Static<typeof Away>;

/** A session of the project: its name, where it is, and when something last happened in it, as it was last noted. */
export const Known = obj({ session: WorkspaceId, name: str(), parent: WorkspaceId, at: int() });
export type Known = Static<typeof Known>;

/** What the project keeps in mind for its conversation, all moments in epoch ms, `0`: never. */
export const Watch = obj({
	/** Its next wake-up, `0`: none, and why it set it. */
	next: int(),
	why: str(),
	/** The wake-ups it didn't set itself, and what the last was about (`report.ts`, `netDue`). */
	woken: arr(int()),
	mark: str(),
	/** When a person last had it open, and when they had the time before that. */
	here: int(),
	before: int(),
	/** When a person last said or pressed something about the work, and when pieces began since. */
	heard: int(),
	begun: arr(int()),
	/** The machine new pieces would work on, while it is too busy for them, else `""`. */
	busy: str(),
	/** The last times it looked after the work by itself. */
	looks: arr(Look),
});
export type Watch = Static<typeof Watch>;
const NOTHING: Watch = {
	next: 0,
	why: "",
	woken: [],
	mark: "",
	here: 0,
	before: 0,
	heard: 0,
	begun: [],
	busy: "",
	looks: [],
};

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
	/** The project's sessions as last seen: the server is no party to Pi's list of the Archive, so this is how one in it is known. */
	known: arr(Known),
	/** The pieces that were finished before words set them to work once more, and how they stood then. */
	again: arr(obj({ task: int(), was: oneOf("done", "review") })),
	/** What the conversation does once pieces are done. */
	later: arr(Later),
	watch: Watch,
	/** What was asked of the person, the oldest first. */
	decisions: arr(Decision),
	/**
	 * Every picture and video kept, also those no piece names any more, to be cleared away once they are old. `seen`: the
	 * conversation has looked at it, and may show it.
	 */
	shelf: arr(obj({ machine: str(), path: str(), at: int(), seen: bool() })),
});
export type Stored = Static<typeof Stored>;

type TaskV8 = Omit<Task, "pictures"> & { readonly pictures: readonly PictureV8[] };
type TaskV5 = Omit<TaskV8, "wait" | "trouble" | "request" | "cost" | "model" | "pictures" | "landed">;
type TaskV3 = Omit<TaskV5, "said">;
type TaskV2 = Omit<TaskV3, "worked">;

type V1 = {
	readonly tasks: readonly (Omit<TaskV2, "options" | "state"> & {
		readonly state: "waiting" | "working" | "needs" | "review" | "done";
	})[];
	readonly settings: { readonly running: boolean; readonly atOnce: number; readonly lands: boolean };
	readonly nudged: readonly WorkspaceId[];
};

/** A list of version 1: what hadn't begun there was started by hand, so it waits for a yes here. */
export const fromV1 = ({ tasks, settings, nudged }: V1): Stored =>
	fromV2({
		tasks: tasks.map((task) => ({
			...task,
			after: [...task.after],
			options: [],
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

type V2 = Omit<V4, "tasks"> & { readonly tasks: readonly TaskV2[] };

/** Work of version 2: how long it took so far isn't known. */
export const fromV2 = (old: V2): Stored => fromV3({ ...old, tasks: old.tasks.map((task) => ({ ...task, worked: 0 })) });

type V3 = Omit<V4, "tasks"> & { readonly tasks: readonly TaskV3[] };

export const fromV3 = (old: V3): Stored => fromV4({ ...old, tasks: old.tasks.map((task) => ({ ...task, said: [] })) });

type V4 = Omit<V5, "settings" | "trusted" | "away" | "known"> & { readonly settings: Omit<V5["settings"], "archives"> };

/** Work of version 4: the conversation is trusted and what is finished is put away, with nothing to press. */
export const fromV4 = (old: V4): Stored =>
	fromV5({ ...old, settings: { ...old.settings, archives: true }, trusted: true, away: [], known: [] });

type V6 = Omit<V7, "watch"> & { readonly watch: Omit<Watch, "looks"> };
export const fromV6 = (old: V6): Stored => fromV7({ ...old, watch: { ...old.watch, looks: [] } });

type V5 = Omit<V6, "tasks" | "settings" | "again" | "later" | "watch"> & {
	readonly tasks: readonly TaskV5[];
	readonly settings: Settings & { readonly atOnce: number };
};

/** Work of version 5: work starts without a yes from now on, as nobody had to choose that it asks; no number at once. */
export const fromV5 = ({ settings: { atOnce: _atOnce, ...settings }, tasks, ...old }: V5): Stored =>
	fromV6({
		...old,
		settings: { ...settings, asks: false },
		tasks: tasks.map((task) => ({ ...task, ...FRESH })),
		again: [],
		later: [],
		watch: NOTHING,
	});

type V7 = Omit<V8, "decisions">;

/** Work of version 7: the questions open then are decisions now, with no request of Pi's own. */
export const fromV7 = (old: V7): Stored =>
	fromV8({
		...old,
		decisions: old.tasks
			.filter(({ state, trouble, session }) => state === "needs" && trouble === "" && session !== null)
			.sort((a, b) => a.at - b.at)
			.map(({ id, session, note, options, at }, nth) => ({
				...UNANSWERED,
				id: nth + 1,
				task: id,
				session: session as WorkspaceId,
				question: note,
				options: options.slice(0, 4),
				at,
				told: true,
			})),
	});

type V8 = Omit<Stored, "tasks" | "shelf"> & { readonly tasks: readonly TaskV8[] };

/** What is on the shelf for `pictures`. */
export const onShelf = (pictures: readonly Picture[]): Stored["shelf"] =>
	pictures.flatMap((one) => filesOf(one).map((path) => ({ machine: one.machine, path, at: one.at, seen: false })));

/** Work of version 8: the pictures kept so far are cleared away in their time too. */
export const fromV8 = (old: V8): Stored => {
	const tasks = old.tasks.map((task) => ({
		...task,
		pictures: task.pictures.map((one) => pictureFromV8(one, task.at)),
	}));
	return { ...old, tasks, shelf: tasks.flatMap(({ pictures }) => onShelf(pictures)) };
};

/** Work of version 10, which had each piece tried by another agent before it was done: what was found, and that it goes on. */
type V10 = Omit<Stored, "tasks"> & {
	readonly tasks: readonly (Task & { readonly points: readonly unknown[]; readonly proof: "" | "trying" | "over" })[];
};

/** A piece that was being tried is at work again: its session is asked once more whether it is done. */
export const fromV10 = (old: V10): Stored => ({
	...old,
	tasks: old.tasks.map(({ points: _points, proof, ...task }) => (proof === "trying" ? { ...task, note: "" } : task)),
});

export const TasksValue = tasksPlugin.thingValue(TasksKind, "tasks-state", {
	version: 11,
	schema: Stored,
	empty: {
		tasks: [],
		settings: { lands: true, asks: false, rules: "", archives: true },
		conversation: null,
		unheard: [],
		nudged: [],
		trusted: true,
		away: [],
		known: [],
		again: [],
		later: [],
		watch: NOTHING,
		decisions: [],
		shelf: [],
	},
	migrate: (old, from) =>
		from === 1
			? fromV1(old as unknown as V1)
			: from === 2
				? fromV2(old as unknown as V2)
				: from === 3
					? fromV3(old as unknown as V3)
					: from === 4
						? fromV4(old as unknown as V4)
						: from === 5
							? fromV5(old as unknown as V5)
							: from === 6
								? fromV6(old as unknown as V6)
								: from === 7
									? fromV7(old as unknown as V7)
									: from === 8
										? fromV8(old as unknown as V8)
										: from === 9
											? (old as unknown as Stored)
											: fromV10(old as unknown as V10),
});
