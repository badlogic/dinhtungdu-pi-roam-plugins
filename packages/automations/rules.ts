// What happens to an automation: due, taken, begun, ended, paused, changed. Each step is one new value from the old one
// and the time, so the store writes it in one go and a stop of the server falls between two steps, never inside one.
import { dayIn, followingRun, isDay, isZone, MINUTE, nextRun, tomorrow, type When } from "./when.ts";

/** Later than this after its time, a run says so. */
export const LATE = 2 * MINUTE;
/** A run that couldn't begin in this long failed. */
export const BEGINS_WITHIN = 10 * MINUTE;
/** A run at work for this long is taken for lost, so it doesn't keep the next one from beginning for good. */
export const ENDS_WITHIN = 24 * 60 * MINUTE;

/** The runs a day an automation may have, until someone says otherwise, and at most. */
export const LIMIT = 24;
export const LIMIT_MAX = 288;

export type How = "done" | "failed" | "stopped";

/** Where a run stands in its session: its message, and the last answer before that. */
export type Place = { readonly conversation: string; readonly entry: number; readonly after: number | null };
/** A quiet run that brought nothing new. */
export type Nothing<S extends string = string> = Place & { readonly at: number; readonly session: S };
/** How many of those are kept, and of those that failed. */
export const NOTHINGS = 20;

/** A run taken and not over. */
export type Run<S extends string = string> = {
	/** Its message has this id: sent again after a stop of the server, it is the same message. */
	readonly id: string;
	/** When it was taken. */
	readonly at: number;
	/** When it was due; `null`: someone pressed Run now. */
	readonly due: number | null;
	readonly late: boolean;
	readonly session: S | null;
	/** When its session got the prompt. */
	readonly sent: number | null;
	/** Where it stands in its session, once its agent said that it brought nothing new. */
	readonly nothing: Place | null;
};

export type Last<S extends string = string> = {
	readonly at: number;
	readonly late: boolean;
	readonly session: S | null;
	readonly how: How;
	/** What went wrong, `""` when nothing did. */
	readonly why: string;
};

export type Automation<S extends string = string> = {
	readonly prompt: string;
	readonly when: When;
	readonly zone: string;
	/** Runs a day at most. */
	readonly limit: number;
	/** Its runs in a session are seen there only by what they bring. */
	readonly quiet: boolean;
	/** Off: paused. */
	readonly on: boolean;
	/** When it runs next by itself. */
	readonly due: number | null;
	readonly running: Run<S> | null;
	readonly last: Last<S> | null;
	/** The quiet runs that brought nothing new, the newest first. */
	readonly nothings: Nothing<S>[];
	/** The quiet runs that failed, by their ids, the newest first. */
	readonly failures: string[];
	/** How many runs `day` had. */
	readonly day: string;
	readonly count: number;
};

export type Given = Pick<Automation, "prompt" | "when" | "zone" | "limit" | "quiet">;
export type Change = { readonly [K in keyof Given]?: Given[K] | undefined };

/** What a rule refuses, by the key of its text (`messages.ts`). */
export class RuleError extends Error {
	readonly key: "past" | "noZone" | "noDay" | "atWork" | "limitReached";
	constructor(key: RuleError["key"]) {
		super(key);
		this.key = key;
	}
}

function firstRun(when: When, zone: string, now: number): number {
	if (!isZone(zone)) throw new RuleError("noZone");
	if (when.kind === "once" && !isDay(when.date)) throw new RuleError("noDay");
	const due = nextRun(when, zone, now);
	if (due === null) throw new RuleError("past");
	return due;
}

export function made(given: Given, now: number): Automation<never> {
	return {
		...given,
		on: true,
		due: firstRun(given.when, given.zone, now),
		running: null,
		last: null,
		nothings: [],
		failures: [],
		day: "",
		count: 0,
	};
}

/** How many runs it had today. */
export const runsToday = ({ zone, day, count }: Pick<Automation, "zone" | "day" | "count">, now: number): number =>
	day === dayIn(zone, now) ? count : 0;

/** Whether it runs by itself now: on, its time come, and the run before it over. */
export const isDue = ({ on, due, running }: Automation, now: number): boolean =>
	on && running === null && due !== null && due <= now;

/**
 * Takes the run that is due: from here on it is under way, and the next one has its time. Past the day's limit it waits
 * for tomorrow instead, still as one run.
 */
export function taken<S extends string>(one: Automation<S>, id: string, now: number): Automation<S> {
	const { due, when, zone } = one;
	if (!isDue(one, now) || due === null) return one;
	if (runsToday(one, now) >= one.limit) {
		const morning = tomorrow(zone, now);
		return { ...one, due: timed(when) ? nextRun(when, zone, morning - 1) : morning };
	}
	const run: Run<S> = { id, at: now, due, late: now - due > LATE, ...BEGUN };
	return counted({ ...one, due: followingRun(when, zone, due, now), running: run }, now);
}

const BEGUN = { session: null, sent: null, nothing: null } as const;

const timed = ({ kind }: When) => kind === "daily" || kind === "weekly";

/** Takes a run someone asked for: also while it is paused or done, and its next time stays. */
export function takenByHand<S extends string>(one: Automation<S>, id: string, now: number): Automation<S> {
	if (one.running !== null) throw new RuleError("atWork");
	if (runsToday(one, now) >= one.limit) throw new RuleError("limitReached");
	return counted({ ...one, running: { id, at: now, due: null, late: false, ...BEGUN } }, now);
}

const counted = <S extends string>(one: Automation<S>, now: number): Automation<S> => ({
	...one,
	day: dayIn(one.zone, now),
	count: runsToday(one, now) + 1,
});

/** Changes run `id`, while it is the one under way. */
function withRun<S extends string>(one: Automation<S>, id: string, change: Partial<Run<S>>): Automation<S> {
	return one.running?.id === id ? { ...one, running: { ...one.running, ...change } } : one;
}
export const begunIn = <S extends string>(one: Automation<S>, id: string, session: S) => withRun(one, id, { session });
export const sentAt = <S extends string>(one: Automation<S>, id: string, sent: number) => withRun(one, id, { sent });

/** The agent says that run `id` brought nothing new: only the one under way in its `session`, and only a quiet one's. */
export const broughtNothing = <S extends string>(
	one: Automation<S>,
	id: string,
	session: S,
	place: Place,
): Automation<S> => (one.quiet && one.running?.session === session ? withRun(one, id, { nothing: place }) : one);

export function ended<S extends string>(one: Automation<S>, id: string, how: How, why: string): Automation<S> {
	const { running } = one;
	if (running?.id !== id) return one;
	const { at, late, session, nothing } = running;
	const nothings =
		how !== "done" || nothing === null || session === null
			? one.nothings
			: [{ ...nothing, at, session }, ...one.nothings].slice(0, NOTHINGS);
	const failures = how === "failed" && one.quiet ? [id, ...one.failures].slice(0, NOTHINGS) : one.failures;
	return { ...one, running: null, last: { at, late, session, how, why }, nothings, failures };
}

/** Paused, or on again: what it would have run meanwhile is not made up for. A run under way goes on. */
export function turned<S extends string>(one: Automation<S>, on: boolean, now: number): Automation<S> {
	if (one.on === on) return one;
	return { ...one, on, due: on ? nextRun(one.when, one.zone, now) : null };
}

/** Other words leave its next time as it is; another time counts from now, and sets a paused one going. */
export function changed<S extends string>(one: Automation<S>, change: Change, now: number): Automation<S> {
	const { prompt = one.prompt, when = one.when, zone = one.zone, limit = one.limit, quiet = one.quiet } = change;
	const next = { ...one, prompt, when, zone, limit, quiet };
	const same = zone === one.zone && JSON.stringify(when) === JSON.stringify(one.when);
	return same ? next : { ...next, on: true, due: firstRun(when, zone, now) };
}

/** When the clock has to look at it next: 0 while a run is under way, `NEVER` while nothing comes. */
export const NEVER = Number.MAX_SAFE_INTEGER;
export const wakesAt = ({ on, due, running }: Automation): number =>
	running !== null ? 0 : on && due !== null ? due : NEVER;
