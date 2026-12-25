// The clock: when a prompt runs next. Nothing here reads the time, it is always handed in, so every weekday, month end
// and change to or from daylight saving can be tested. Wall times are a time zone's own: 09:00 stays 09:00 all year.
import { arr, int, lit, obj, type Static, str, union } from "@earendil-works/pi-roam/v1";

export const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** The shortest time between two runs, in minutes, and the longest (a year). */
export const EVERY_MIN = 5;
export const EVERY_MAX = 525_600;

const Time = str({ pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$" });
const Day = str({ pattern: "^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$" });

/** When a prompt runs. `days`: 1 is Monday, 7 is Sunday. */
export const When = union([
	obj({ kind: lit("once"), date: Day, time: Time }),
	obj({ kind: lit("daily"), time: Time }),
	obj({ kind: lit("weekly"), days: arr(int({ min: 1, max: 7 }), { min: 1, max: 7 }), time: Time }),
	obj({ kind: lit("every"), minutes: int({ min: EVERY_MIN, max: EVERY_MAX }) }),
]);
export type When = Static<typeof When>;

/** A day and a minute on a zone's clocks, held as if it were UTC: only ever compared and added to. */
type Wall = number;

const formats = new Map<string, Intl.DateTimeFormat>();

/** Whether `zone` names a time zone. */
export function isZone(zone: string): boolean {
	try {
		formatOf(zone);
		return true;
	} catch {
		return false;
	}
}

function formatOf(zone: string): Intl.DateTimeFormat {
	let format = formats.get(zone);
	if (format === undefined) {
		format = new Intl.DateTimeFormat("en-US", {
			timeZone: zone,
			calendar: "iso8601",
			numberingSystem: "latn",
			hourCycle: "h23",
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			hour: "2-digit",
			minute: "2-digit",
			second: "2-digit",
		});
		formats.set(zone, format);
	}
	return format;
}

/** What the zone's clocks show at `at`. */
function wallAt(zone: string, at: number): Wall {
	const part: Record<string, number> = {};
	for (const { type, value } of formatOf(zone).formatToParts(at)) part[type] = Number(value);
	const { year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = part;
	return Date.UTC(year, month - 1, day, hour, minute, second);
}

/**
 * The moment the zone's clocks show `wall`. Shown twice (the clocks went back): the first time. Never shown (they went
 * forward over it): as long after the jump as it was meant to be after the last hour before it, so 02:30 is 03:30.
 */
function momentOf(zone: string, wall: Wall): number {
	const offsetAt = (at: number) => wallAt(zone, at) - at;
	const before = wall - offsetAt(wall - DAY);
	const after = wall - offsetAt(wall + DAY);
	const shown = [before, after].filter((at) => wallAt(zone, at) === wall);
	return shown.length > 0 ? Math.min(...shown) : before;
}

const wallOf = (date: string, time: string): Wall => Date.parse(`${date}T${time}:00Z`);
const dateOf = (wall: Wall): string => new Date(wall).toISOString().slice(0, 10);

/** The day it is in `zone` at `at`, as `2026-03-29`. */
export const dayIn = (zone: string, at: number): string => dateOf(wallAt(zone, at));

/** The time it is in `zone` at `at`, as `09:00`. */
export const timeIn = (zone: string, at: number): string => new Date(wallAt(zone, at)).toISOString().slice(11, 16);

/** When the day after `at`'s begins in `zone`. */
export function tomorrow(zone: string, at: number): number {
	return momentOf(zone, wallOf(dayIn(zone, at), "00:00") + DAY);
}

/** Whether there is such a day: no 30 February. */
export const isDay = (date: string): boolean => {
	const at = wallOf(date, "00:00");
	return !Number.isNaN(at) && dateOf(at) === date;
};

/** 1 is Monday, 7 is Sunday. */
const weekdayOf = (wall: Wall): number => new Date(wall).getUTCDay() || 7;

/** The first run after `after`; `null` when there is none left. */
export function nextRun(when: When, zone: string, after: number): number | null {
	if (when.kind === "every") return after + when.minutes * MINUTE;
	if (when.kind === "once") {
		const at = momentOf(zone, wallOf(when.date, when.time));
		return at > after ? at : null;
	}
	const today = wallOf(dayIn(zone, after), when.time);
	// A week and a day: today's may be past, and the only weekday chosen may be today's.
	for (let days = 0; days <= 8; days++) {
		const wall = today + days * DAY;
		if (when.kind === "weekly" && !when.days.includes(weekdayOf(wall))) continue;
		const at = momentOf(zone, wall);
		if (at > after) return at;
	}
	return null;
}

/**
 * The run after the one due at `due`, taken at `now`. What came due in between is that same run: however long Pi or the
 * Mac slept, one run makes up for all of it. Every so often keeps its beat while it keeps up, and starts anew after.
 */
export function followingRun(when: When, zone: string, due: number, now: number): number | null {
	if (when.kind === "once") return null;
	if (when.kind !== "every") return nextRun(when, zone, Math.max(due, now));
	const next = due + when.minutes * MINUTE;
	return next > now ? next : now + when.minutes * MINUTE;
}
