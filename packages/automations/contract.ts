// The plugin's kind and names. An automation (`tung.automations.automation`) is a prompt with its times. Where it lives
// says where it goes: in a session, that session gets the prompt each time and keeps its context; in a project, every
// run gets a new session there. Data only: every facet imports it.
import {
	arr,
	bool,
	editor,
	type IdOf,
	int,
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
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { messages } from "./messages.ts";
import { automationsPlugin } from "./plugin.ts";
import { LIMIT_MAX } from "./rules.ts";
import { When } from "./when.ts";

/** The Automations app: the list of all there are. */
export const AutomationsApp = automationsPlugin.app("app");

/** An automation's one view. */
export const AutomationView = automationsPlugin.view("automation");

/** A run's message, as the transcript shows it: the prompt without what the agent is told around it. */
export type Said = {
	readonly prompt: string;
	readonly due: number | null;
	readonly late: boolean;
	/** The automation's name then; older runs have it only as their message's author. */
	readonly name?: string;
	/** Which run it is, where that is quiet: it may end without an answer, and the chat shows nothing of its work. */
	readonly quiet?: Quiet;
};
export type Quiet = {
	readonly thing: string;
	readonly id: string;
	/** Should it fail, a line of its own says so (`FailedEntry`); older ones only their automation knows. */
	readonly told?: true;
};
export const SaidEntry = automationsPlugin.entry<Said>("run");

/** A quiet run that failed, in its session: the chat has it itself, whatever becomes of the automation. */
export type Failed = Pick<Said, "prompt" | "due" | "late"> & {
	readonly name: string;
	/** When it was told what to do. */
	readonly at: number;
	readonly why: string;
};
export const FailedEntry = automationsPlugin.entry<Failed>("failed");

export const Prompt = str({ min: 1, max: 20_000 });
export const Zone = str({ min: 1, max: 100 });
export const Limit = int({ min: 1, max: LIMIT_MAX });

/** Where a run stands in its session. */
const place = {
	conversation: str(),
	/** Its message's entry there. */
	entry: int(),
	/** The entry of the last answer before it: what the chat shows last. */
	after: nullable(int()),
};
export const Place = obj(place);

/** Where a run that brought nothing new stands in its session. */
export const Nothing = obj({
	/** When it was taken. */
	at: int(),
	session: WorkspaceId,
	...place,
});
export type Nothing = Static<typeof Nothing>;

const stateV1 = {
	prompt: str(),
	when: When,
	zone: str(),
	/** Runs a day at most, and how many the day `day` had. */
	limit: int(),
	day: str(),
	count: int(),
	/** Off: paused. */
	on: bool(),
	/** When it runs next by itself (epoch ms); `null`: paused, or done. */
	due: nullable(int()),
	/** The run under way; its session is there once it has one. */
	running: nullable(obj({ at: int(), late: bool(), session: nullable(WorkspaceId) })),
	last: nullable(
		obj({
			at: int(),
			late: bool(),
			session: nullable(WorkspaceId),
			how: oneOf("done", "failed", "stopped"),
			why: str(),
		}),
	),
};
const stateV2 = {
	...stateV1,
	/** Its runs in a session are seen there only by what they bring: an answer with news, a question, a failure. */
	quiet: bool(),
};
/** One as people and agents read it. */
export const State = obj({
	...stateV2,
	/** The quiet runs that brought nothing new, the newest first: the chat doesn't show them. */
	nothings: arr(Nothing),
	/** The quiet runs that failed, by their ids: the chat shows their line, whatever else there is to see. */
	failures: arr(str()),
});
export type State = Static<typeof State>;

const makeV1 = { prompt: Prompt, when: When, zone: Zone, limit: opt(Limit) };
export const Make = obj({ ...makeV1, quiet: opt(bool()) });
export type Make = Static<typeof Make>;
const changeV1 = { prompt: opt(Prompt), when: opt(When), zone: opt(Zone), limit: opt(Limit) };
export const Change = obj({ ...changeV1, quiet: opt(bool()) });

const AutomationKindV1 = automationsPlugin.thing("automation", {
	version: 1,
	make: { atLeast: editor },
	input: obj(makeV1),
	state: { now: obj(stateV1) },
	methods: {
		change: method(obj(changeV1)),
		/** Pauses it, or sets it going again. */
		turn: method(obj({ on: bool() })),
		/** Runs it once now, besides its times. */
		run: method(obj({})),
		/** Deletes it. The sessions of its runs stay. */
		remove: method(obj({})),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["now"], atLeast: viewer },
		steer: {
			label: messages.message("tickSteer"),
			for: "people",
			gives: ["read", "change", "turn", "run", "remove"],
			atLeast: editor,
		},
		/** The agents of a project's sessions are no editors of what lives in the project, and look after these all the same. */
		tend: {
			label: messages.message("tickSteer"),
			for: "agents",
			gives: ["read", "change", "turn", "run", "remove"],
			atLeast: participant,
		},
	},
});
/** Version 2: one can be quiet. */
const AutomationKindV2 = AutomationKindV1.evolve((e) => e.state("now", obj(stateV2)).args("change", Change), {
	input: Make,
});
/** Version 3: it says where its runs with nothing new stand. */
export const AutomationKind = AutomationKindV2.evolve((e) => e.state("now", State));
export type AutomationId = IdOf<typeof AutomationKind>;
export const AutomationId = str<AutomationId>();

/**
 * What a session's own agents may do besides: make an automation in the project it is in, where they have no role of
 * their own, whose runs get new sessions beside theirs; and say that a quiet run under way here brought nothing new.
 */
export const Beside = automationsPlugin.remote("beside", {
	version: 3,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		make: method(obj({ name: str({ min: 1, max: 200 }), input: Make }), AutomationId),
		/** `noted`: that run is under way in this session, and its automation quiet. */
		nothingNew: method(obj({ thing: AutomationId, id: str(), place: Place }), obj({ noted: bool() })),
	},
});

/** Every automation in Pi, for the app's list. */
export const AllAutomations = automationsPlugin.selection("all", {
	kinds: [AutomationKind],
	depth: "everything",
	sort: [{ by: "name", dir: "asc" }],
});

/** Where one can be made from the app: the projects, and the sessions with what was done last first. */
export const ProjectsHere = automationsPlugin.selection("projects", {
	kinds: [Project],
	depth: "below",
	sort: [{ by: "name", dir: "asc" }],
});
export const SessionsHere = automationsPlugin.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "below",
	sort: [{ by: "touchedAt", dir: "desc" }],
});
