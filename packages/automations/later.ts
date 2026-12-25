// When "in an hour" is.
import { dayIn, timeIn } from "./when.ts";

const HOUR = 60 * 60_000;

/** An hour from `now` on the clocks of `zone`, to the minute after: never sooner. */
export const inAnHour = (now: number, zone: string) => {
	const at = Math.ceil((now + HOUR) / 60_000) * 60_000;
	return { kind: "once", date: dayIn(zone, at), time: timeIn(zone, at) } as const;
};
