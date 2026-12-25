// A project's work (`tung.tasks.list`, one per project, a configuration): the pieces its conversation split off, each done
// by a session of its own, and where each stands. People steer it from the project's home. The sessions reach it through
// `Work`: the conversation starts and follows pieces there, a piece's own session says how it went.
import {
	admin,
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
import { ControlAnswer } from "@earendil-works/pi-roam/v1/sessions";
import { messages } from "./messages.ts";
import { tasksPlugin } from "./plugin.ts";

/** A project's home: its message box with what is going on under it. */
export const HomeView = tasksPlugin.view("home");

/** A piece's first message, as its transcript shows it: the words of the piece, without what every session is told. */
export type Given = { readonly title: string; readonly brief: string };
export const GivenEntry = tasksPlugin.entry<Given>("given");

/**
 * What was done with the project's sessions, as a line in its conversation: by the conversation for the person, or, with
 * `finished`, by the project itself once their work was done. `parent`: where a session is; `was`: its name before.
 */
export type Did = {
	readonly did: "archived" | "restored" | "renamed" | "stopped" | "told";
	readonly finished: boolean;
	readonly sessions: {
		readonly session: string;
		readonly parent: string;
		readonly name: string;
		readonly was: string;
	}[];
};
export const DidEntry = tasksPlugin.entry<Did>("did");

/** What the conversation hears of its pieces, as its transcript shows it. */
export type News = {
	readonly lines: { readonly title: string; readonly what: "done" | "needs"; readonly session?: string }[];
};
export const NewsEntry = tasksPlugin.entry<News>("news");

/** How many sessions work at once: at most, and until someone says otherwise. */
export const AT_ONCE_MAX = 8;
export const AT_ONCE = 3;

/** How many pieces start without being asked about. */
export const UNASKED = 2;

/**
 * `proposed`: waits for the person's yes; `waiting`: begins when there is room and nothing before it is left; `working`;
 * `needs`: has a question; `review`: finished, not on the main branch yet; `stopped`: by a person; `done`.
 */
export const TaskState = oneOf("proposed", "waiting", "working", "needs", "review", "stopped", "done");
export type TaskState = Static<typeof TaskState>;

/** Something said about a piece before its session began, which gets it as it does. */
export const Word = obj({
	text: str(),
	/** The person who said it; `""`: the project's conversation. */
	by: str(),
});
export type Word = Static<typeof Word>;

export const Task = obj({
	/** Its number in this project. */
	id: int(),
	title: str(),
	/** What its session is told. */
	brief: str(),
	/** The ones to be done before it. */
	after: arr(int()),
	state: TaskState,
	session: nullable(WorkspaceId),
	/** What its session last said of it: what was done, or its question. */
	note: str(),
	/** Short answers to its question to press, none for an open one. */
	options: arr(str()),
	/** When it came into this state (epoch ms). */
	at: int(),
	/** How long its session worked on it until then (ms), without the time it waited or stood still. */
	worked: int(),
	said: arr(Word),
});
export type Task = Static<typeof Task>;

const SettingsV4 = obj({
	atOnce: int({ min: 1, max: AT_ONCE_MAX }),
	lands: bool(),
	asks: bool(),
	rules: str({ max: 8_000 }),
});
export const Settings = obj({
	atOnce: int({ min: 1, max: AT_ONCE_MAX }),
	/** Finished work goes on the main branch by itself. */
	lands: bool(),
	/** The person is asked before more than `UNASKED` pieces start. */
	asks: bool(),
	/** What every piece's session is told besides its own piece. */
	rules: str({ max: 8_000 }),
	/** The sessions of finished pieces go to the Archive by themselves. */
	archives: bool(),
});
export type Settings = Static<typeof Settings>;
export const SettingsChange = obj({
	atOnce: opt(int({ min: 1, max: AT_ONCE_MAX })),
	lands: opt(bool()),
	asks: opt(bool()),
	rules: opt(str({ max: 8_000 })),
	archives: opt(bool()),
});
const SettingsChangeV4 = obj({
	atOnce: opt(int({ min: 1, max: AT_ONCE_MAX })),
	lands: opt(bool()),
	asks: opt(bool()),
	rules: opt(str({ max: 8_000 })),
});

/**
 * Whether the project's conversation may manage the project's sessions on its own. `on`: what the person set; `works`:
 * whether it does; `why`: who can write in the conversation without being Admin of the project, which keeps it from it.
 */
export const Trust = obj({ on: bool(), works: bool(), why: arr(str()) });
export type Trust = Static<typeof Trust>;

const Title = str({ min: 1, max: 200 });
const Brief = str({ min: 1, max: 20_000 });
const After = arr(int(), { max: 50 });
const Words = str({ min: 1, max: 20_000 });

export const NewTask = obj({ title: Title, brief: Brief, after: opt(After) });
export type NewTask = Static<typeof NewTask>;

const TaskV3 = obj({
	id: int(),
	title: str(),
	brief: str(),
	after: arr(int()),
	state: TaskState,
	session: nullable(WorkspaceId),
	note: str(),
	options: arr(str()),
	at: int(),
	worked: int(),
});
const TaskV2 = obj({
	id: int(),
	title: str(),
	brief: str(),
	after: arr(int()),
	state: TaskState,
	session: nullable(WorkspaceId),
	note: str(),
	options: arr(str()),
	at: int(),
});
const TaskV1 = obj({
	id: int(),
	title: str(),
	brief: str(),
	after: arr(int()),
	state: oneOf("waiting", "working", "needs", "review", "done"),
	session: nullable(WorkspaceId),
	note: str(),
	at: int(),
});
const SettingsV1 = obj({ running: bool(), atOnce: int({ min: 1, max: AT_ONCE_MAX }), lands: bool() });

/** Version 1: a list with a page of its own, started and paused by hand. */
const TasksKindV1 = tasksPlugin.thing("list", {
	version: 1,
	make: { atLeast: editor },
	input: obj({}),
	state: { tasks: arr(TaskV1), settings: SettingsV1 },
	methods: {
		add: method(obj({ tasks: arr(NewTask, { min: 1, max: 50 }) }), arr(int())),
		change: method(obj({ task: int(), title: opt(Title), brief: opt(Brief), after: opt(After) })),
		remove: method(obj({ task: int() })),
		set: method(obj({ running: opt(bool()), atOnce: opt(int({ min: 1, max: AT_ONCE_MAX })), lands: opt(bool()) })),
		answer: method(obj({ task: int(), text: Words })),
		land: method(obj({ task: int() }), obj({ landed: bool() })),
		done: method(obj({ task: int() })),
		again: method(obj({ task: int() })),
		plan: method(obj({ wish: Words }), WorkspaceId),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["tasks", "settings"], atLeast: viewer },
		run: {
			label: messages.message("tickRun"),
			for: "people",
			gives: ["read", "add", "change", "remove", "set", "answer", "land", "done", "again", "plan"],
			atLeast: editor,
		},
		lead: {
			label: messages.message("tickRun"),
			for: "agents",
			gives: ["read", "add", "change", "remove", "set", "answer", "land", "done", "again"],
			atLeast: participant,
		},
	},
});

const one = obj({ task: int() });
/** One piece, or (`null`) every one it can be done to. */
const oneOrAll = obj({ task: nullable(int()) });

/** Version 2: a project's one conversation and what it has going, on the project's home. */
const TasksKindV2 = TasksKindV1.evolve((e) =>
	e
		.state("tasks", arr(TaskV2))
		.state("settings", SettingsV4)
		.addState("conversation", nullable(WorkspaceId))
		.args("set", SettingsChangeV4)
		.removeMethod("add")
		.removeMethod("plan")
		.removeMethod("change")
		/** The project's conversation, made when there is none (left). */
		.addMethod("talk", obj({}), WorkspaceId)
		/** Says yes to what is proposed. */
		.addMethod("start", oneOrAll, obj({}))
		/** Stops what is going on or would begin. */
		.addMethod("stop", oneOrAll, obj({}))
		.addMethod("goOn", one, obj({}))
		.removeTick("lead")
		.changeTick("read", { gives: ["tasks", "settings", "conversation"] })
		.changeTick("run", {
			gives: ["read", "remove", "set", "answer", "land", "done", "again", "talk", "start", "stop", "goOn"],
		}),
);
/** Version 3: how long each piece was worked on. */
const TasksKindV3 = TasksKindV2.evolve((e) => e.state("tasks", arr(TaskV3)));
/** Version 4: what was said about a piece before it began. */
const TasksKindV4 = TasksKindV3.evolve((e) => e.state("tasks", arr(Task)));
/** Version 5: finished sessions are archived, and the conversation manages the project's sessions while it is trusted to. */
export const TasksKind = TasksKindV4.evolve(
	(e) =>
		e
			.state("settings", Settings)
			.args("set", SettingsChange)
			.addMethod("trust", obj({}), Trust)
			.addMethod("setTrusted", obj({ on: bool() }), Trust)
			.changeTick("run", {
				gives: [
					"read",
					"remove",
					"set",
					"answer",
					"land",
					"done",
					"again",
					"talk",
					"start",
					"stop",
					"goOn",
					"trust",
				],
			})
			/** An Admin's alone, and a person's: no agent changes what it is trusted with. */
			.addTick("entrust", { label: messages.message("tickEntrust"), gives: ["read", "setTrusted"] }),
	{ for: { entrust: "people" }, atLeast: { entrust: admin } },
);
export type TasksId = IdOf<typeof TasksKind>;
export const TasksId = str<TasksId>();

export const Finished = union([
	obj({ kind: lit("landed"), commits: int() }),
	/** Nothing to land, or landing is the person's here. */
	obj({ kind: lit("kept") }),
	obj({ kind: lit("conflict"), files: arr(str()) }),
]);
export type Finished = Static<typeof Finished>;

/** Which sessions are projects' conversations: a project's own, so the sidebar lists them as no session of it. */
export const Conversations = tasksPlugin.remote("conversations", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { all: arr(obj({ session: SessionId, project: WorkspaceId })) },
	methods: {},
});

export const Overview = obj({
	settings: Settings,
	tasks: arr(Task),
	/** The project's other sessions, which a person began outside its conversation: those up, and those idle lately. */
	others: arr(
		obj({ session: WorkspaceId, name: str(), state: oneOf("working", "failed", "needs", "idle"), touchedAt: int() }),
	),
});

/** A session of the project, whoever began it. `piece`: the number of the piece it does. */
export const Session = obj({
	session: WorkspaceId,
	name: str(),
	state: oneOf("working", "failed", "needs", "idle", "archived"),
	/** When something last happened in it, or it was archived (epoch ms). */
	at: int(),
	piece: nullable(int()),
});
export type Session = Static<typeof Session>;

/** What came of doing something to several sessions: those it was done to, and those left as they are, with why. */
export const Handled = obj({
	done: arr(obj({ session: WorkspaceId, name: str() })),
	left: arr(obj({ session: WorkspaceId, name: str(), why: str() })),
});
export type Handled = Static<typeof Handled>;
export const Sessions = arr(WorkspaceId, { min: 1, max: 50 });

/** What a session has to do with its project's work, for that session's own agents. */
export const Work = tasksPlugin.remote("work", {
	version: 7,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		/** What its agent is told of its part, `""` for a session that has none. */
		told: method(obj({}), str()),
		read: method(obj({}), Overview),
		/** Splits pieces off. `proposed`: they wait for the person's yes. */
		start: method(
			obj({ pieces: arr(NewTask, { min: 1, max: 30 }), ask: bool() }),
			obj({ list: TasksId, ids: arr(int()), proposed: bool() }),
		),
		/** Makes a session a person began on their own a piece, and has it go on with `text`. Answers its number. */
		take: method(obj({ session: WorkspaceId, text: Words }), obj({ list: TasksId, ids: arr(int()) })),
		/** Says something to a piece's session, which goes on with it. */
		tell: method(obj({ task: int(), text: Words })),
		stop: method(oneOrAll),
		again: method(one),
		remove: method(one),
		done: method(one),
		land: method(one, obj({ landed: bool() })),
		set: method(SettingsChange),
		/** The project's conversation alone, while it is trusted: every session of the project. */
		sessions: method(obj({ archived: bool() }), arr(Session)),
		/** `stop`: also those at work, which are stopped first. */
		archive: method(obj({ sessions: Sessions, stop: bool() }), Handled),
		restore: method(obj({ sessions: Sessions }), Handled),
		rename: method(obj({ session: WorkspaceId, name: str({ min: 1, max: 200 }) })),
		/** What a session's agent answered last. */
		answers: method(obj({ session: WorkspaceId, entries: int({ min: 1, max: 100 }) }), ControlAnswer),
		say: method(obj({ session: WorkspaceId, text: Words })),
		interrupt: method(obj({ session: WorkspaceId }), obj({ stopped: bool() })),
		/** A piece's own session: it is done. */
		finish: method(obj({ note: str({ min: 1, max: 4_000 }) }), Finished),
		/** A piece's own session: it can't go on without an answer. */
		need: method(obj({ question: str({ min: 1, max: 4_000 }), options: arr(str({ min: 1, max: 60 }), { max: 4 }) })),
		/** Its agent goes on after it needed something. */
		resumed: method(obj({})),
		/** A run of its agent ended; `failed`: why, when it did not answer; `stopped`: someone stopped it. */
		ended: method(obj({ run: str({ max: 200 }), failed: nullable(str({ max: 2_000 })), stopped: bool() })),
	},
});
