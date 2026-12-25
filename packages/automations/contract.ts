// The plugin's kind and names. An automation (`tung.automations.automation`) is a prompt with its times. Where it lives
// says where it goes: in a session, that session gets the prompt each time and keeps its context; in a project, every
// run gets a new session there. Data only: every facet imports it.
import {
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
export type Said = { readonly prompt: string; readonly due: number | null; readonly late: boolean };
export const SaidEntry = automationsPlugin.entry<Said>("run");

export const Prompt = str({ min: 1, max: 20_000 });
export const Zone = str({ min: 1, max: 100 });
export const Limit = int({ min: 1, max: LIMIT_MAX });

/** One as people and agents read it. */
export const State = obj({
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
});
export type State = Static<typeof State>;

export const Make = obj({ prompt: Prompt, when: When, zone: Zone, limit: opt(Limit) });
export type Make = Static<typeof Make>;
export const Change = obj({ prompt: opt(Prompt), when: opt(When), zone: opt(Zone), limit: opt(Limit) });

export const AutomationKind = automationsPlugin.thing("automation", {
	version: 1,
	make: { atLeast: editor },
	input: Make,
	state: { now: State },
	methods: {
		change: method(Change),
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
export type AutomationId = IdOf<typeof AutomationKind>;
export const AutomationId = str<AutomationId>();

/**
 * What a session's own agents may do in the project it is in, where they have no role of their own: make an automation
 * there, whose runs get new sessions beside theirs.
 */
export const Beside = automationsPlugin.remote("beside", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: { make: method(obj({ name: str({ min: 1, max: 200 }), input: Make }), AutomationId) },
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
