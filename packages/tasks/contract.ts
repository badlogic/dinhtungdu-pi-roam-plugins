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
	num,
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
import { ModelChoice, ThinkingLevel } from "@earendil-works/pi-roam/v1/harness";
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
	/** The project's work, for what its lines show live; not in news of before. */
	readonly list?: string;
	readonly lines: {
		readonly title: string;
		readonly what: "done" | "needs" | "failed" | "asks";
		readonly session?: string;
		/** Since when it waits on the person so: what it says later is news of its own. */
		readonly at?: number;
		/** The piece's number, and the request of Pi's own that waits in its session. */
		readonly task?: number;
		readonly request?: string;
	}[];
};
export const NewsEntry = tasksPlugin.entry<News>("news");

/** The conversation's own wake-up, as its transcript shows it: why it was set, when it came, and how late (ms). */
export type Woke = { readonly why: string; readonly at: number; readonly late: number };
export const WokeEntry = tasksPlugin.entry<Woke>("woke");

/** What the project's conversation said to a piece's session, as its transcript has it. */
export type ToldTo = { readonly text: string };
export const ToldEntry = tasksPlugin.entry<ToldTo>("told");

/** Pages and lists of before had a number of sessions at once, up to 8. */
const AT_ONCE_WAS = int({ min: 1, max: 8 });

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

/** A picture as it is kept, and its size in pixels (0: not known). */
export const Shot = obj({ path: str(), width: int(), height: int() });
export type Shot = Static<typeof Shot>;
/** What a piece's session shows of its work: the view now, the same view before it, and a video of it (`""`: none). */
const KEPT = { now: Shot, before: nullable(Shot), video: str() };
export const Kept = obj(KEPT);
export type Kept = Static<typeof Kept>;
/** Files on `machine`, in the uploads of `place`, kept since `at`. */
export const Picture = obj({ ...KEPT, machine: str(), place: WorkspaceId, at: int() });
export type Picture = Static<typeof Picture>;
/** One as the chat shows it, with the piece it is of. */
export const Shown = obj({ task: int(), title: str(), picture: Picture });
export type Shown = Static<typeof Shown>;

/** What a piece's session is to run on, chosen before it has one; `""`: as the project has it. */
const ModelOrNull = nullable(obj({ provider: str(), model: str(), thinking: str() }));

/** What a piece waits for that isn't another piece: `""` nothing, `calm` a moment the machine has room, else why. */
export const CALM = "calm";
const Wait = str({ max: 200 });

const TASK = {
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
	/** Why it is held back (`CALM`, or the conversation's words), `""`: it isn't. */
	wait: Wait,
	/**
	 * What it `needs` when that isn't an answer to its question: its session `failed`, or asks for something itself; or
	 * it `talks` with the person there and has answered them.
	 */
	trouble: oneOf("", "failed", "asks", "talks"),
	/** The request of Pi's own its session waits on, `""`: none. */
	request: str(),
	/** What its session cost so far (dollars, at list price). */
	cost: num(),
	model: ModelOrNull,
	pictures: arr(Picture),
	/** What of it is on the main branch: its last commit there and how many up to it, for each time it landed. */
	landed: arr(obj({ commit: str(), commits: int() })),
};
export const Task = obj(TASK);
export type Task = Static<typeof Task>;

/**
 * One question only the person can answer, asked by a piece's session or, with `task` 0, by the project's conversation.
 * Pi's own request (`request`) carries it to the Inbox; how it stands, and its answer, are kept here.
 */
export const Decision = obj({
	id: int(),
	task: int(),
	/** Who asked, and hears the answer. */
	session: WorkspaceId,
	/** Pi's request for it, `""`: none. */
	request: str(),
	question: str(),
	/** Up to four answers to press, the one recommended first where `because` says why. */
	options: arr(str()),
	because: str(),
	/** What happens if nobody answers, `""`: nothing worth a word. */
	unanswered: str(),
	at: int(),
	/** `left`: the person leaves it to Pi; `closed`: it no longer matters. */
	state: oneOf("open", "answered", "left", "closed"),
	answer: str(),
	/** How often it was answered: a change is an answer too. */
	answers: int(),
	/** The files as they were when the answer came, and whether something was built on it since. */
	print: str(),
	built: bool(),
	/** The conversation has its card. */
	told: bool(),
	/** The person pressed "Something else": what they write next is about it. */
	else: bool(),
});
export type Decision = Static<typeof Decision>;

/** What is asked, as Pi's request keeps it (`request.ts`) and its card draws it before anything else is known. */
export const Question = obj({
	/** Who asked: whoever reads it there reaches the project's work from there too. */
	session: WorkspaceId,
	list: str(),
	decision: int(),
	question: str({ max: 4_000 }),
	options: arr(str(), { max: 4 }),
	because: str(),
	unanswered: str(),
});
export type Question = Static<typeof Question>;

/** An answer on its way to who asked. Its card shows it, so the message itself takes no room. */
export type Decided = { readonly decision: number; readonly question: string; readonly answer: string };
export const DecidedEntry = tasksPlugin.entry<Decided>("decided");

const SettingsV4 = obj({
	atOnce: AT_ONCE_WAS,
	lands: bool(),
	asks: bool(),
	rules: str({ max: 8_000 }),
});
const SettingsV5 = obj({
	atOnce: AT_ONCE_WAS,
	lands: bool(),
	asks: bool(),
	rules: str({ max: 8_000 }),
	archives: bool(),
});
export const Settings = obj({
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
const SettingsChangeV5 = obj({
	atOnce: opt(AT_ONCE_WAS),
	lands: opt(bool()),
	asks: opt(bool()),
	rules: opt(str({ max: 8_000 })),
	archives: opt(bool()),
});
export const SettingsChange = obj({
	lands: opt(bool()),
	asks: opt(bool()),
	rules: opt(str({ max: 8_000 })),
	archives: opt(bool()),
});
const SettingsChangeV4 = obj({
	atOnce: opt(AT_ONCE_WAS),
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

const NewTaskV1 = obj({ title: Title, brief: Brief, after: opt(After) });
/** A model as `pi__providers__model_provider` names it; a level left out is the project's. */
export const Model = obj({ provider: str({ max: 200 }), model: str({ max: 200 }) });
export const NewTask = obj({
	title: Title,
	brief: Brief,
	after: opt(After),
	wait: opt(Wait),
	model: opt(Model),
	thinking: opt(ThinkingLevel),
});
export type NewTask = Static<typeof NewTask>;

/** What can be changed about a piece. All but its title and model is about one not begun yet. */
export const Change = {
	title: opt(Title),
	brief: opt(Brief),
	after: opt(After),
	/** Holds it back, `""` no longer. */
	wait: opt(Wait),
	/** Ahead of all others that wait. */
	first: opt(bool()),
	/** Now, whatever it waits for. */
	begin: opt(bool()),
	model: opt(Model),
	thinking: opt(ThinkingLevel),
};

const TaskV8 = obj({ ...TASK, pictures: arr(obj({ machine: str(), path: str(), before: str() })) });
const TaskV5 = obj({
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
	said: arr(Word),
});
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
const SettingsV1 = obj({ running: bool(), atOnce: AT_ONCE_WAS, lands: bool() });

/** Version 1: a list with a page of its own, started and paused by hand. */
const TasksKindV1 = tasksPlugin.thing("list", {
	version: 1,
	make: { atLeast: editor },
	input: obj({}),
	state: { tasks: arr(TaskV1), settings: SettingsV1 },
	methods: {
		add: method(obj({ tasks: arr(NewTaskV1, { min: 1, max: 50 }) }), arr(int())),
		change: method(obj({ task: int(), title: opt(Title), brief: opt(Brief), after: opt(After) })),
		remove: method(obj({ task: int() })),
		set: method(obj({ running: opt(bool()), atOnce: opt(AT_ONCE_WAS), lands: opt(bool()) })),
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
const TasksKindV4 = TasksKindV3.evolve((e) => e.state("tasks", arr(TaskV5)));
/** Version 5: finished sessions are archived, and the conversation manages the project's sessions while it is trusted to. */
const TasksKindV5 = TasksKindV4.evolve(
	(e) =>
		e
			.state("settings", SettingsV5)
			.args("set", SettingsChangeV5)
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
/** What the page says beside the pieces: a machine too busy for more (its name, or `""`), and the next look (`0`: none). */
const Outlook = obj({ busy: str(), next: int() });
/** A look at the work the conversation had by itself: when (epoch ms), and why. */
export const Look = obj({ at: int(), why: str() });
const OutlookV7 = obj({ busy: str(), next: int(), looks: arr(Look) });
/** Version 6: no number of sessions at once, and what holds a piece back. */
const TasksKindV6 = TasksKindV5.evolve((e) =>
	e
		.state("tasks", arr(TaskV8))
		.state("settings", Settings)
		.args("set", SettingsChange)
		.addState("outlook", Outlook)
		.changeTick("read", { gives: ["tasks", "settings", "conversation", "outlook"] }),
);
/** Version 7: when the conversation looked after the work by itself, which its chat doesn't say. */
const TasksKindV7 = TasksKindV6.evolve((e) => e.state("outlook", OutlookV7));
/** Version 8: questions as decisions, each a request of Pi's own. */
const TasksKindV8 = TasksKindV7.evolve((e) =>
	e
		.addState("decisions", arr(Decision))
		/** Answers one, or answers it anew while nothing was built on the first answer. */
		.addMethod("decide", obj({ decision: int(), text: Words }), obj({}))
		/** The next thing the person writes is about this one. */
		.addMethod("other", obj({ decision: int() }), obj({}))
		/** Where its card stands in the transcript of `session`: an entry's id, `0` for nowhere. */
		.addMethod("find", obj({ decision: int(), session: WorkspaceId }), obj({ entry: int() }))
		.changeTick("read", { gives: ["tasks", "settings", "conversation", "outlook", "decisions"] })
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
				"decide",
				"other",
				"find",
			],
		}),
);
/** Version 9: pictures with their size, and videos. */
const TasksKindV9 = TasksKindV8.evolve((e) => e.state("tasks", arr(Task)));
/** Version 10: what the conversation starts with, as the person chose it with their first words. */
export const TasksKind = TasksKindV9.evolve((e) => e.args("talk", obj({ model: opt(ModelChoice) })));
export type TasksId = IdOf<typeof TasksKind>;
export const TasksId = str<TasksId>();

export const Finished = union([
	obj({ kind: lit("landed"), commits: int() }),
	/** Nothing to land, or landing is the person's here. */
	obj({ kind: lit("kept") }),
	obj({ kind: lit("conflict"), files: arr(str()) }),
	/** Something was said to its session that it hasn't read: it isn't done. */
	obj({ kind: lit("more") }),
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

/** A piece as the conversation reads it, in few words. */
export const Row = obj({
	id: int(),
	title: str(),
	state: TaskState,
	session: nullable(WorkspaceId),
	/** How it stands, in one line. */
	says: str(),
	note: str(),
	options: arr(str()),
	after: arr(int()),
	wait: str(),
	at: int(),
	minutes: int(),
	cost: num(),
});

export const Later = obj({ after: arr(int()), text: str() });
export type Later = Static<typeof Later>;

const OVERVIEW = {
	settings: obj({ lands: bool(), asks: bool(), archives: bool() }),
	/** Those open, and those done lately; `more`: how many done before. */
	tasks: arr(Row),
	more: int(),
	/** What the pieces have to run on, a line for each machine, and how long they usually take. */
	machines: arr(str()),
	usual: str(),
	/** The conversation's own wake-up, and what it does once some pieces are done. */
	wake: nullable(obj({ at: int(), why: str() })),
	later: arr(Later),
	/** What happened since the person was last here. */
	since: obj({ at: int(), lines: arr(str()) }),
	/** Dollars at list price: all pieces, and this conversation. */
	cost: obj({ pieces: num(), here: num() }),
};
/** The project's pieces and what bears on them. */
export const PiecesNow = obj(OVERVIEW);
export const Overview = obj({
	...OVERVIEW,
	/** The project's other sessions, which a person began outside its conversation: those up, and those idle lately. */
	others: arr(
		obj({ session: WorkspaceId, name: str(), state: oneOf("working", "failed", "needs", "idle"), touchedAt: int() }),
	),
});

/** One piece's or session's work, looked at closely. */
export const Seen = obj({
	session: nullable(WorkspaceId),
	says: str(),
	brief: str(),
	/** What its agent said last, and when. */
	answer: str(),
	at: int(),
	commits: arr(str()),
	files: arr(str()),
	uncommitted: arr(str()),
	/** The project's checks (`tung.checks`) of its files as they are, `""` where that isn't on. */
	checks: str(),
	cost: num(),
	pictures: arr(Picture),
});
export type Seen = Static<typeof Seen>;

/** How words reach a session: at its next step, once its turn is over, or in place of what it is at. */
export const When = oneOf("now", "after", "instead");
export type When = Static<typeof When>;

/** How words were delivered, in words. */
export const Told = obj({ how: oneOf("now", "after", "instead", "began", "kept"), says: str() });
export type Told = Static<typeof Told>;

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

const Saying = str({ min: 1, max: 4_000 });
/** An answer on a button, and why it is the one recommended. */
export const Option = str({ min: 1, max: 60 });
export const Half = str({ max: 120 });
/** A piece by its number, or another session of the project. */
const Whom = { task: opt(int()), session: opt(WorkspaceId) };
export const PICTURES_MAX = 4;

/** What a session has to do with its project's work, for that session's own agents. */
export const Work = tasksPlugin.remote("work", {
	version: 11,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		/** What its agent is told of its part, `""` for a session that has none. */
		told: method(obj({}), str()),
		/** Whether this session does a piece of the project's work. */
		isPiece: method(obj({}), bool()),
		/** Takes a turn on the machine this session works on for a heavy run: `""`, or why it has none now. */
		turn: method(obj({ call: str({ max: 200 }) }), str()),
		turnOver: method(obj({ call: str({ max: 200 }) })),
		read: method(obj({}), Overview),
		look: method(obj(Whom), Seen),
		/** Splits pieces off. `proposed`: they wait for the person's yes. */
		start: method(
			obj({ pieces: arr(NewTask, { min: 1, max: 30 }), ask: bool() }),
			obj({ list: TasksId, ids: arr(int()), proposed: bool(), waits: str() }),
		),
		/** Makes a session a person began on their own a piece, and has it go on with `text`. Answers its number. */
		take: method(obj({ session: WorkspaceId, text: Words }), obj({ list: TasksId, ids: arr(int()) })),
		/** Says something to a piece's session, or to another of the project's, which goes on with it. */
		tell: method(obj({ ...Whom, text: Words, when: When }), Told),
		/** A piece, a session, or (`task: null`) every piece. */
		stop: method(obj({ task: opt(nullable(int())), session: opt(WorkspaceId) }), obj({ stopped: bool() })),
		change: method(obj({ task: int(), ...Change }), obj({ says: str() })),
		again: method(one),
		remove: method(one),
		done: method(one),
		land: method(one, obj({ landed: bool() })),
		/** The project's conversation alone, and only as the person's message has it: takes a landed piece back. */
		undo: method(one, obj({ task: int(), done: bool() })),
		/** The project's conversation alone: when it looks at its work next, or what it does once pieces are done. */
		wake: method(
			obj({ at: opt(int()), after: opt(arr(int(), { min: 1, max: 50 })), why: str({ max: 2_000 }) }),
			obj({ next: int(), later: arr(Later) }),
		),
		set: method(SettingsChange),
		/** The project's conversation alone, while it is trusted: every session of the project. */
		sessions: method(obj({ archived: bool() }), arr(Session)),
		/** `stop`: also those at work, which are stopped first. */
		archive: method(obj({ sessions: Sessions, stop: bool() }), Handled),
		restore: method(obj({ sessions: Sessions }), Handled),
		rename: method(obj({ session: WorkspaceId, name: str({ min: 1, max: 200 }) })),
		/** The place whose uploads keep what this session shows of its work. */
		shelf: method(obj({}), WorkspaceId),
		/** A piece's own session: it is done, and what it shows is on its shelf. */
		finish: method(obj({ note: Saying, pictures: arr(Kept, { max: PICTURES_MAX }) }), Finished),
		/** The project's conversation alone: what its chat is to show, of these pieces or of the newest there is. */
		show: method(obj({ tasks: opt(arr(int(), { min: 1, max: 3 })) }), arr(Shown)),
		/** A piece's own session, or the project's conversation: only the person can answer this. */
		need: method(
			obj({
				question: Saying,
				options: arr(Option, { max: 4 }),
				because: Half,
				unanswered: str({ max: 300 }),
			}),
			obj({ list: TasksId, decision: int() }),
		),
		/** Pi's request for it stands (`""`: it couldn't be made, and nothing was asked). */
		asked: method(obj({ decision: int(), request: str() })),
		/** What the person decided in words, by whom they said it to. */
		decide: method(obj({ decision: int(), answer: Saying })),
		/** A run of its agent began. */
		resumed: method(obj({})),
		/** A run of its agent ended; `failed`: why, when it did not answer; `stopped`: someone stopped it. */
		ended: method(obj({ run: str({ max: 200 }), failed: nullable(str({ max: 2_000 })), stopped: bool() })),
	},
});
