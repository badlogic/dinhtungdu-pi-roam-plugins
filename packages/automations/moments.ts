// Times and schedules in the reader's words.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useState } from "react";
import { messages } from "./messages.ts";
import { dayIn, MINUTE, timeIn, tomorrow, type When } from "./when.ts";

const DAY = 24 * 60 * MINUTE;
/** A Monday. */
const MONDAY = Date.UTC(2026, 0, 5);

/** Monday to Sunday, short and whole. */
export function weekdayNames(locale: string | undefined): readonly (readonly [short: string, long: string])[] {
	const name = (weekday: "short" | "long", day: number) =>
		new Intl.DateTimeFormat(locale, { weekday, timeZone: "UTC" }).format(MONDAY + day * DAY);
	return [0, 1, 2, 3, 4, 5, 6].map((day) => [name("short", day), name("long", day)]);
}

/** The time now, told anew every half a minute, so "tomorrow" becomes "today" on a page left open. */
export function useNow(): number {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), MINUTE / 2);
		return () => clearInterval(timer);
	}, []);
	return now;
}

export type Moments = {
	/** `today at 09:00`, `Tue, 3 Mar at 09:00`: as the clocks of `zone` show it. */
	readonly at: (zone: string, moment: number) => string;
	/** `09:00`, and the day before it once that is over: on the reader's own clock. */
	readonly brief: (moment: number) => string;
	readonly when: (when: When) => string;
	/** `, Berlin time` where the reader's own clocks show another. */
	readonly zoneOf: (zone: string) => string;
	/** `2h ago`. */
	readonly ago: (moment: number, now: number) => string;
	/** What a form makes, said back: `Weekdays at 09:00, first tomorrow`. */
	readonly plan: (when: When, zone: string, first: number) => string;
};

/** The reader's own time zone: a run's time is told on their clocks, whatever its times keep to. */
export const ownZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function useMoments(): Moments {
	const { t, locale } = useMessages(messages);
	return useMemo(() => {
		const day = (date: string) => {
			const moment = Date.parse(`${date}T00:00:00Z`);
			const year = new Date().getFullYear() === Number(date.slice(0, 4)) ? undefined : "numeric";
			return new Intl.DateTimeFormat(locale, {
				weekday: "short",
				day: "numeric",
				month: "short",
				year,
				timeZone: "UTC",
			}).format(moment);
		};
		const at = (zone: string, moment: number) => {
			const [date, time, now] = [dayIn(zone, moment), timeIn(zone, moment), Date.now()];
			const today = dayIn(zone, now);
			if (date === today) return t("today", time);
			if (date === dayIn(zone, tomorrow(zone, now))) return t("tomorrow", time);
			if (tomorrow(zone, moment) <= now && dayIn(zone, tomorrow(zone, moment)) === today)
				return t("yesterday", time);
			return t("onDay", day(date), time);
		};
		const brief = (moment: number) => {
			const zone = ownZone();
			return dayIn(zone, moment) === dayIn(zone, Date.now()) ? timeIn(zone, moment) : at(zone, moment);
		};
		const when = (one: When) => {
			if (one.kind === "every") return t("every", one.minutes);
			if (one.kind === "daily") return t("daily", one.time);
			if (one.kind === "once") return t("once", t("onDay", day(one.date), one.time));
			const names = weekdayNames(locale);
			return t("weekly", daysIn(one.days, names, t("weekdays")), one.time);
		};
		const own = ownZone();
		const zoneOf = (zone: string) =>
			zone === own ? "" : `, ${t("zone", (zone.split("/").at(-1) ?? zone).replaceAll("_", " "))}`;
		const ago = (moment: number, now: number) => {
			const minutes = Math.floor((now - moment) / MINUTE);
			if (minutes < 1) return t("justNow");
			const [count, unit] =
				minutes < 60
					? ([minutes, "minute"] as const)
					: minutes < 1_440
						? ([Math.floor(minutes / 60), "hour"] as const)
						: ([Math.floor(minutes / 1_440), "day"] as const);
			return new Intl.RelativeTimeFormat(locale, { style: "narrow" }).format(-count, unit);
		};
		const plan = (one: When, zone: string, first: number) => {
			if (one.kind === "every") return t("planned", when(one), at(zone, first));
			const zoned = zoneOf(zone);
			if (one.kind === "once") return t("once", at(zone, first)) + zoned;
			const [date, now] = [dayIn(zone, first), Date.now()];
			const on =
				date === dayIn(zone, now)
					? t("firstToday")
					: date === dayIn(zone, tomorrow(zone, now))
						? t("firstTomorrow")
						: t("firstOn", day(date));
			return t("planned", when(one) + zoned, on);
		};
		return { at, brief, when, zoneOf, ago, plan };
	}, [t, locale]);
}

function daysIn(
	days: readonly number[],
	names: readonly (readonly [short: string, long: string])[],
	weekdays: string,
): string {
	if (days.join() === "1,2,3,4,5") return weekdays;
	const [only] = days;
	if (days.length === 1 && only !== undefined) return names[only - 1]?.[1] ?? "";
	return days.map((day) => names[day - 1]?.[0]).join(", ");
}
