// A session's checks as its page and its own agent reach them: the project's commands, what they said last and of which
// files, and the goal the agent works towards.
import {
	arr,
	bool,
	int,
	lit,
	MessageSchema,
	method,
	nullable,
	obj,
	oneOf,
	PersonId,
	Server,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { checksPlugin } from "./plugin.ts";

export const COMMANDS_MAX = 12;
export const ROUNDS = 5;
export const ROUNDS_MAX = 20;

export const Commands = arr(str({ min: 1, max: 500 }), { max: COMMANDS_MAX });

/** One command as it went, or goes: its exit code (`null`: it didn't end by itself) and the end of its output. */
export const Result = obj({
	command: str(),
	state: oneOf("waiting", "running", "passed", "failed"),
	exit: nullable(int()),
	output: str(),
	/** How long it took (ms). */
	took: int(),
});
export type Result = Static<typeof Result>;

/**
 * How the files there are now stand: `none`: no commands are set; `unknown`: they never ran here; `stale`: the files or
 * the commands changed since they ran.
 */
export const Standing = oneOf("none", "unknown", "passed", "failed", "stale", "running");
export type Standing = Static<typeof Standing>;

/**
 * What the agent works towards. `over`: `""` while it goes on; `reached`: the checks pass; `rounds`: too many;
 * `same`: one failure kept coming back; `stopped`: by a person; `failed`: the agent or the checks couldn't go on (`why`).
 */
export const Goal = obj({
	text: str({ max: 8_000 }),
	/** How often the agent may try, and which try this is, from 1. */
	rounds: int({ min: 1, max: ROUNDS_MAX }),
	round: int({ min: 1 }),
	over: oneOf("", "reached", "rounds", "same", "stopped", "failed"),
	why: nullable(MessageSchema),
	/** What failed at the end of each round, as `failureOf` names it. */
	failures: arr(str()),
	by: nullable(obj({ person: PersonId, name: str() })),
});
export type Goal = Static<typeof Goal>;

export const Now = obj({
	/** Whether anyone knows yet: not in the first moment, while the session's folder is looked at. */
	looked: bool(),
	standing: Standing,
	/** The commands in force, and those an agent proposed instead. */
	commands: arr(str()),
	proposed: nullable(arr(str())),
	results: arr(Result),
	/** When they last ran to the end (epoch ms), `0`: never. */
	at: int(),
	/** The files changed while they ran, so what they said is of no one state. */
	moved: bool(),
	goal: nullable(Goal),
	/** Why there can't be checks here: no repository, a machine out of reach, git's own words. */
	problem: nullable(MessageSchema),
});
export type Now = Static<typeof Now>;

export const GoalText = str({ min: 1, max: 8_000 });
export const Rounds = int({ min: 1, max: ROUNDS_MAX });

/** A session's checks, for whoever may choose where the session works: they run commands there. */
export const SessionChecks = checksPlugin.remote("session", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { now: Now },
	methods: {
		/** The commands the project's own files suggest. */
		suggested: method(obj({}), arr(str())),
		/** Puts `commands` in force for every session in this folder; it also settles what was proposed. */
		use: method(obj({ commands: Commands })),
		dismiss: method(obj({})),
		run: method(obj({})),
		/** Stops the run under way, and the goal. */
		stop: method(obj({})),
		aim: method(obj({ text: GoalText, rounds: Rounds })),
	},
});

/** How a run ended, as an agent or another plugin reads it. */
export const Outcome = obj({
	/** `stopped`: before the end. `stale`: the files changed while the commands ran. */
	state: oneOf("none", "passed", "failed", "stale", "stopped"),
	results: arr(Result),
});
export type Outcome = Static<typeof Outcome>;

/** What the session's own agent asks, and what its worker tells. */
export const AgentChecks = checksPlugin.remote("agent", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		propose: method(obj({ commands: Commands }), union([obj({ kind: lit("proposed") }), obj({ kind: lit("same") })])),
		run: method(obj({}), Outcome),
		/** A turn of the main conversation ended; `failed`: why, when it did not answer; `stopped`: someone stopped it. */
		ended: method(obj({ failed: nullable(str({ max: 2_000 })), stopped: bool() })),
	},
});

/** What Pi says to the agent for a goal, as the transcript shows it: without what only the agent needs. */
export type Said = {
	readonly kind: "aim" | "again";
	readonly text: string;
	readonly round: number;
	readonly of: number;
};
export const SaidEntry = checksPlugin.entry<Said>("said");
