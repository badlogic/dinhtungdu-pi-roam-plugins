// What a session's own agents ask of the server and tell it about their project's work: the conversation starts and follows
// pieces there, a piece's own session says how it went.
import {
	arr,
	bool,
	int,
	lit,
	method,
	nullable,
	num,
	obj,
	oneOf,
	opt,
	Server,
	SessionId,
	type Static,
	str,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { TasksId } from "./contract.ts";
import { tasksPlugin } from "./plugin.ts";
import { Change, Kept, Later, NewTask, Picture, Point, SettingsChange, Shown, TaskState, Words } from "./shapes.ts";

export const Finished = union([
	obj({ kind: lit("landed"), commits: int() }),
	/** Nothing to land, or landing is the person's here. */
	obj({ kind: lit("kept") }),
	obj({ kind: lit("conflict"), files: arr(str()) }),
	/** It is tried in the running app first, once its turn has ended: then it lands, or hears what failed. */
	obj({ kind: lit("tries") }),
	/** Something was said to its session that it hasn't read: it isn't done. */
	obj({ kind: lit("more") }),
]);
export type Finished = Static<typeof Finished>;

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
	/** What done means for it and how each was found in the running app, and that in words (`""`: nobody tried it). */
	points: arr(Point),
	proof: str(),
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

const one = obj({ task: int() });
/** A piece by its number, or another session of the project. */
const Whom = { task: opt(int()), session: opt(WorkspaceId) };

export const PICTURES_MAX = 4;

/** What a session has to do with its project's work, for that session's own agents. */
export const Work = tasksPlugin.remote("work", {
	version: 12,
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
