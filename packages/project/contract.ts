// The project's tasks (`tung.project.tasks`): what is to be done, what waits for what, and where each task stands. People
// and agents add tasks and start the list; each task then gets a session of its own. That session says how it ended
// through `Work`, which only it can reach.
import {
	arr,
	bool,
	editor,
	type IdOf,
	int,
	lit,
	method,
	nullable,
	obj,
	oneOf,
	opt,
	participant,
	Server,
	SessionId,
	type Static,
	str,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { projectPlugin } from "./plugin.ts";

export const TasksView = projectPlugin.view("tasks");

/** How many sessions work at once: at most, and until someone says otherwise. */
export const AT_ONCE_MAX = 8;
export const AT_ONCE = 3;

/**
 * `waiting`: not begun; `working`: its session is on it; `needs`: it needs a person or the lead; `review`: finished, its
 * work not on the main branch yet; `done`.
 */
export const TaskState = oneOf("waiting", "working", "needs", "review", "done");
export type TaskState = Static<typeof TaskState>;

export const Task = obj({
	/** Its number in this list. */
	id: int(),
	title: str(),
	/** What its session is told. */
	brief: str(),
	/** The tasks to be done before it. */
	after: arr(int()),
	state: TaskState,
	session: nullable(WorkspaceId),
	/** What its session last said of it: what was done, or what it needs. */
	note: str(),
	/** When it came into this state (epoch ms). */
	at: int(),
});
export type Task = Static<typeof Task>;

export const Settings = obj({
	/** Tasks are begun as soon as they can be. */
	running: bool(),
	atOnce: int({ min: 1, max: AT_ONCE_MAX }),
	/** A finished task's work goes on the main branch by itself. */
	lands: bool(),
});
export type Settings = Static<typeof Settings>;

const Title = str({ min: 1, max: 200 });
const Brief = str({ min: 1, max: 20_000 });
const After = arr(int(), { max: 50 });

export const NewTask = obj({ title: Title, brief: Brief, after: opt(After) });
export type NewTask = Static<typeof NewTask>;

export const TasksKind = projectPlugin.thing("tasks", {
	version: 1,
	make: { atLeast: editor },
	input: obj({}),
	state: { tasks: arr(Task), settings: Settings },
	methods: {
		/** Adds tasks, in this order; `after` may name one added here by the number it gets. Answers their numbers. */
		add: method(obj({ tasks: arr(NewTask, { min: 1, max: 50 }) }), arr(int())),
		change: method(obj({ task: int(), title: opt(Title), brief: opt(Brief), after: opt(After) })),
		/** Takes a task off the list. Its session stays. */
		remove: method(obj({ task: int() })),
		set: method(obj({ running: opt(bool()), atOnce: opt(int({ min: 1, max: AT_ONCE_MAX })), lands: opt(bool()) })),
		/** Tells a task's session something, and it goes on. */
		answer: method(obj({ task: int(), text: str({ min: 1, max: 20_000 }) })),
		/** Puts a finished task's work on the main branch. A conflict goes back to its session. */
		land: method(obj({ task: int() }), obj({ landed: bool() })),
		/** Marks a task done, whatever its session says. */
		done: method(obj({ task: int() })),
		/** Begins a task anew, in a new session. */
		again: method(obj({ task: int() })),
		/** Opens a session that plans `wish` with the person and puts the tasks here. */
		plan: method(obj({ wish: str({ min: 1, max: 20_000 }) }), WorkspaceId),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["tasks", "settings"], atLeast: viewer },
		run: {
			label: messages.message("tickRun"),
			for: "people",
			gives: ["read", "add", "change", "remove", "set", "answer", "land", "done", "again", "plan"],
			atLeast: editor,
		},
		/** As Run, for the agents of any session in the project: the one that plans is one of them. */
		lead: {
			label: messages.message("tickLead"),
			for: "agents",
			gives: ["read", "add", "change", "remove", "set", "answer", "land", "done", "again"],
			atLeast: participant,
		},
	},
});
export type TasksId = IdOf<typeof TasksKind>;
export const TasksId = str<TasksId>();

export const Finished = union([
	obj({ kind: lit("landed"), commits: int() }),
	/** Nothing to land, or landing is the person's here. */
	obj({ kind: lit("kept") }),
	obj({ kind: lit("conflict"), files: arr(str()) }),
]);
export type Finished = Static<typeof Finished>;

/** The task a session was begun for, for that session's own agents. */
export const Work = projectPlugin.remote("work", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		finish: method(obj({ note: str({ min: 1, max: 4_000 }) }), Finished),
		need: method(obj({ question: str({ min: 1, max: 4_000 }) })),
		/** Its agent goes on after it needed something. */
		resumed: method(obj({})),
		/** A run of its agent ended; `failed`: why, when it did not answer. */
		ended: method(obj({ run: str({ max: 200 }), failed: nullable(str({ max: 2_000 })) })),
	},
});
