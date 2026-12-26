// The versions a project's work had before (`contract.ts` has the one there is), and how it is shown to a page that still has
// one of them. Never changed: a step is added.
import {
	admin,
	arr,
	bool,
	editor,
	int,
	method,
	nullable,
	obj,
	oneOf,
	opt,
	participant,
	type Static,
	str,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { tasksPlugin } from "./plugin.ts";
import { toV8 } from "./proof.ts";
import {
	After,
	Brief,
	Decision,
	Look,
	Settings,
	SettingsChange,
	TASK,
	type Task,
	TaskState,
	Title,
	Trust,
	Word,
	Words,
} from "./shapes.ts";

/** Pages and lists of before had a number of sessions at once, up to 8. */
const AT_ONCE = int({ min: 1, max: 8 });

const SettingsV4 = obj({
	atOnce: AT_ONCE,
	lands: bool(),
	asks: bool(),
	rules: str({ max: 8_000 }),
});

const SettingsV5 = obj({
	atOnce: AT_ONCE,
	lands: bool(),
	asks: bool(),
	rules: str({ max: 8_000 }),
	archives: bool(),
});

const SettingsChangeV5 = obj({
	atOnce: opt(AT_ONCE),
	lands: opt(bool()),
	asks: opt(bool()),
	rules: opt(str({ max: 8_000 })),
	archives: opt(bool()),
});

const SettingsChangeV4 = obj({
	atOnce: opt(AT_ONCE),
	lands: opt(bool()),
	asks: opt(bool()),
	rules: opt(str({ max: 8_000 })),
});

const NewTaskV1 = obj({ title: Title, brief: Brief, after: opt(After) });

const { points: _points, proof: _proof, ...TASK_V9 } = TASK;
const TaskV9 = obj(TASK_V9);

const TaskV8 = obj({ ...TASK_V9, pictures: arr(obj({ machine: str(), path: str(), before: str() })) });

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

const SettingsV1 = obj({ running: bool(), atOnce: AT_ONCE, lands: bool() });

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
		set: method(obj({ running: opt(bool()), atOnce: opt(AT_ONCE), lands: opt(bool()) })),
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
const TasksKindV9 = TasksKindV8.evolve((e) => e.state("tasks", arr(TaskV9)));

/** Version 10: what the conversation starts with, as the person chose it with their first words. */
export const TasksKindV10 = TasksKindV9.evolve((e) => e.args("talk", obj({ model: opt(ModelChoice) })));

/** What a page of before knows: a number at once, which nothing goes by any more. */
const AT_ONCE_WAS = 3;
const settingsV5 = (settings: Settings) => ({ ...settings, atOnce: AT_ONCE_WAS });
const settingsV4 = ({ archives: _archives, ...settings }: Settings) => ({ ...settings, atOnce: AT_ONCE_WAS });
const withoutAtOnce = <T extends { readonly atOnce?: number | undefined }>({ atOnce: _atOnce, ...given }: T) => given;
/** Nothing was chosen for the conversation then. */
const TALK_AS_IT_IS = { talk: { args: (given: object) => given } };
const AS_IT_IS = { set: { args: withoutAtOnce }, ...TALK_AS_IT_IS };
const taskV9 = ({ points: _points, proof: _proof, ...task }: Task) => task;
const taskV8 = ({ pictures, points: _points, proof: _proof, ...task }: Task) => ({
	...task,
	pictures: pictures.map(toV8),
});
const taskV5 = ({
	wait: _wait,
	trouble: _trouble,
	request: _request,
	cost: _cost,
	model: _model,
	pictures: _pictures,
	landed: _landed,
	points: _points,
	proof: _proof,
	...task
}: Task) => task;
const taskV3 = (task: Task) => {
	const { said: _said, ...rest } = taskV5(task);
	return rest;
};
const taskV2 = (task: Task) => {
	const { worked: _worked, ...rest } = taskV3(task);
	return rest;
};

/** What a page that still has an earlier version sends and reads. It reads on so until it reloads with the plugin. */
export const earlier = {
	1: {
		state: { tasks: () => [], settings: ({ lands }: Settings) => ({ running: true, atOnce: AT_ONCE_WAS, lands }) },
		methods: {
			set: { args: ({ lands }: { readonly lands?: boolean | undefined }) => ({ lands }) },
			add: "refuse",
			plan: "refuse",
			change: "refuse",
		},
	},
	2: { state: { tasks: (tasks: readonly Task[]) => tasks.map(taskV2), settings: settingsV4 }, methods: AS_IT_IS },
	3: { state: { tasks: (tasks: readonly Task[]) => tasks.map(taskV3), settings: settingsV4 }, methods: AS_IT_IS },
	4: { state: { tasks: (tasks: readonly Task[]) => tasks.map(taskV5), settings: settingsV4 }, methods: AS_IT_IS },
	5: { state: { tasks: (tasks: readonly Task[]) => tasks.map(taskV5), settings: settingsV5 }, methods: AS_IT_IS },
	6: {
		state: {
			tasks: (tasks: readonly Task[]) => tasks.map(taskV8),
			outlook: ({ busy, next }: Static<typeof OutlookV7>) => ({ busy, next }),
		},
		methods: TALK_AS_IT_IS,
	},
	7: { state: { tasks: (tasks: readonly Task[]) => tasks.map(taskV8) }, methods: TALK_AS_IT_IS },
	8: { state: { tasks: (tasks: readonly Task[]) => tasks.map(taskV8) }, methods: TALK_AS_IT_IS },
	9: { state: { tasks: (tasks: readonly Task[]) => tasks.map(taskV9) }, methods: TALK_AS_IT_IS },
	10: { state: { tasks: (tasks: readonly Task[]) => tasks.map(taskV9) } },
} as const;
