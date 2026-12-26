// What a project's work is made of: its pieces, their pictures, the decisions, the settings, and what can be given about them.
import {
	arr,
	bool,
	int,
	nullable,
	num,
	obj,
	oneOf,
	opt,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ThinkingLevel } from "@earendil-works/pi-roam/v1/harness";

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
export const KEPT = { now: Shot, before: nullable(Shot), video: str() };

export const Kept = obj(KEPT);
export type Kept = Static<typeof Kept>;

/** Files on `machine`, in the uploads of `place`, kept since `at`. */
export const Picture = obj({ ...KEPT, machine: str(), place: WorkspaceId, at: int() });
export type Picture = Static<typeof Picture>;

/** One as the chat shows it, with the piece it is of. */
export const Shown = obj({ task: int(), title: str(), picture: Picture });
export type Shown = Static<typeof Shown>;

/** What done means for a piece, a plain sentence each that a person could check. As many as `tung.checks` takes. */
export const Points = arr(str({ min: 1, max: 300 }), { max: 12 });

/** One of them, and how whoever tried it in the running app found it. `untried` is no proof, and `unchecked` neither. */
export const Point = obj({
	text: str(),
	standing: oneOf("untried", "proven", "failed", "unchecked"),
	/** What was seen in the end, what went wrong, or why it couldn't be checked. */
	note: str(),
	/** Which of the piece's pictures shows it, by its path (`""`: none). */
	picture: str(),
});
export type Point = Static<typeof Point>;

/** What a piece's session is to run on, chosen before it has one; `""`: as the project has it. */
export const ModelOrNull = nullable(obj({ provider: str(), model: str(), thinking: str() }));

/** What a piece waits for that isn't another piece: `""` nothing, `calm` a moment the machine has room, else why. */
export const CALM = "calm";

export const Wait = str({ max: 200 });

export const TASK = {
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
	points: arr(Point),
	/**
	 * Its session says it is done, and it is tried in the running app now (`trying`) or was (`over`): it isn't done before
	 * that. `""`: neither, as while it works, or where nothing is proven by itself.
	 */
	proof: oneOf("", "trying", "over"),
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

export const SettingsChange = obj({
	lands: opt(bool()),
	asks: opt(bool()),
	rules: opt(str({ max: 8_000 })),
	archives: opt(bool()),
});

/**
 * Whether the project's conversation may manage the project's sessions on its own. `on`: what the person set; `works`:
 * whether it does; `why`: who can write in the conversation without being Admin of the project, which keeps it from it.
 */
export const Trust = obj({ on: bool(), works: bool(), why: arr(str()) });
export type Trust = Static<typeof Trust>;

/** A look at the work the conversation had by itself: when (epoch ms), and why. */
export const Look = obj({ at: int(), why: str() });

export const Later = obj({ after: arr(int()), text: str() });
export type Later = Static<typeof Later>;

export const Title = str({ min: 1, max: 200 });

export const Brief = str({ min: 1, max: 20_000 });

export const After = arr(int(), { max: 50 });

export const Words = str({ min: 1, max: 20_000 });

/** A model as `pi__providers__model_provider` names it; a level left out is the project's. */
export const Model = obj({ provider: str({ max: 200 }), model: str({ max: 200 }) });

export const NewTask = obj({
	title: Title,
	brief: Brief,
	after: opt(After),
	/** Left out, they come from its brief. */
	points: opt(Points),
	wait: opt(Wait),
	model: opt(Model),
	thinking: opt(ThinkingLevel),
});
export type NewTask = Static<typeof NewTask>;

/** What can be changed about a piece. All but its title, points and model is about one not begun yet. */
export const Change = {
	title: opt(Title),
	brief: opt(Brief),
	/** At any time, also once it has begun: what is right for it now. */
	points: opt(Points),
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
