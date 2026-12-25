// The clock: weekdays, month ends, the changes to and from daylight saving, and long sleeps, each at a time handed in.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dayIn, followingRun, isDay, isZone, MINUTE, nextRun, timeIn, tomorrow, type When } from "../when.ts";

const BERLIN = "Europe/Berlin";
const at = (iso: string) => Date.parse(iso);
const iso = (moment: number | null) => (moment === null ? null : new Date(moment).toISOString().slice(0, 16));
const next = (when: When, zone: string, after: string) => iso(nextRun(when, zone, at(after)));
const DAILY: When = { kind: "daily", time: "09:00" };

describe("the next run", () => {
	it("is today while its time is to come, else tomorrow", () => {
		assert.equal(next(DAILY, BERLIN, "2026-01-15T07:59:00Z"), "2026-01-15T08:00");
		assert.equal(next(DAILY, BERLIN, "2026-01-15T08:00:00Z"), "2026-01-16T08:00");
	});
	it("goes over the ends of months, of the year and of February", () => {
		assert.equal(next(DAILY, "UTC", "2026-01-31T09:00:00Z"), "2026-02-01T09:00");
		assert.equal(next(DAILY, "UTC", "2026-12-31T10:00:00Z"), "2027-01-01T09:00");
		assert.equal(next(DAILY, "UTC", "2026-02-28T10:00:00Z"), "2026-03-01T09:00");
		assert.equal(next(DAILY, "UTC", "2028-02-28T10:00:00Z"), "2028-02-29T09:00");
	});
	it("is on the weekdays chosen, a week later when only today's is and it is past", () => {
		// 15 January 2026 is a Thursday.
		const when = (...days: number[]): When => ({ kind: "weekly", days, time: "09:00" });
		assert.equal(next(when(1, 3), "UTC", "2026-01-15T12:00:00Z"), "2026-01-19T09:00");
		assert.equal(next(when(7), "UTC", "2026-01-15T12:00:00Z"), "2026-01-18T09:00");
		assert.equal(next(when(4), "UTC", "2026-01-15T08:00:00Z"), "2026-01-15T09:00");
		assert.equal(next(when(4), "UTC", "2026-01-15T12:00:00Z"), "2026-01-22T09:00");
		assert.equal(next(when(6, 7), "UTC", "2026-01-30T12:00:00Z"), "2026-01-31T09:00");
	});
	it("takes the weekday of its own zone, not of the world's clock", () => {
		// Monday 09:00 in Auckland is Sunday 20:00 UTC.
		const monday: When = { kind: "weekly", days: [1], time: "09:00" };
		assert.equal(next(monday, "Pacific/Auckland", "2026-01-15T00:00:00Z"), "2026-01-18T20:00");
	});
	it("keeps its wall time over both changes of the clocks", () => {
		assert.equal(next(DAILY, BERLIN, "2026-03-28T12:00:00Z"), "2026-03-29T07:00");
		assert.equal(next(DAILY, BERLIN, "2026-10-24T12:00:00Z"), "2026-10-25T08:00");
		assert.equal(next(DAILY, "America/New_York", "2026-03-07T20:00:00Z"), "2026-03-08T13:00");
	});
	it("runs an hour later at a time the clocks jump over, and that day only", () => {
		const night: When = { kind: "daily", time: "02:30" };
		assert.equal(next(night, BERLIN, "2026-03-28T12:00:00Z"), "2026-03-29T01:30");
		assert.equal(timeIn(BERLIN, at("2026-03-29T01:30:00Z")), "03:30");
		assert.equal(next(night, BERLIN, "2026-03-29T01:30:00Z"), "2026-03-30T00:30");
	});
	it("runs once at a time the clocks show twice", () => {
		const night: When = { kind: "daily", time: "02:30" };
		assert.equal(next(night, BERLIN, "2026-10-24T12:00:00Z"), "2026-10-25T00:30");
		assert.equal(next(night, BERLIN, "2026-10-25T00:30:00Z"), "2026-10-26T01:30");
	});
	it("is there once for once, and never for a time that has passed", () => {
		const once: When = { kind: "once", date: "2026-03-29", time: "09:00" };
		assert.equal(next(once, BERLIN, "2026-01-01T00:00:00Z"), "2026-03-29T07:00");
		assert.equal(next(once, BERLIN, "2026-03-29T07:00:00Z"), null);
	});
	it("is so many minutes on for every so often, whatever the clocks do", () => {
		assert.equal(next({ kind: "every", minutes: 90 }, BERLIN, "2026-03-29T00:30:00Z"), "2026-03-29T02:00");
	});
});

describe("the run after one that is taken", () => {
	const after = (when: When, due: string, now: string) => iso(followingRun(when, "UTC", at(due), at(now)));
	it("comes after a sleep of ten days once, not ten times", () => {
		assert.equal(after(DAILY, "2026-01-05T09:00:00Z", "2026-01-15T14:00:00Z"), "2026-01-16T09:00");
		assert.equal(after(DAILY, "2026-01-05T09:00:00Z", "2026-01-15T08:00:00Z"), "2026-01-15T09:00");
	});
	it("keeps the beat of every so often, and starts anew after a sleep", () => {
		const hourly: When = { kind: "every", minutes: 60 };
		assert.equal(after(hourly, "2026-01-05T09:00:00Z", "2026-01-05T09:00:04Z"), "2026-01-05T10:00");
		assert.equal(after(hourly, "2026-01-05T09:00:00Z", "2026-01-07T11:20:00Z"), "2026-01-07T12:20");
	});
	it("is none for once", () => {
		assert.equal(
			after({ kind: "once", date: "2026-01-05", time: "09:00" }, "2026-01-05T09:00:00Z", "2026-01-06T09:00:00Z"),
			null,
		);
	});
	it("is never the one just taken, wherever the clock stands", () => {
		for (const zone of [BERLIN, "America/New_York", "Australia/Lord_Howe", "Asia/Kathmandu"])
			for (const time of ["00:00", "02:15", "02:30", "23:59"]) {
				let due = nextRun({ kind: "daily", time }, zone, at("2026-01-01T00:00:00Z")) ?? 0;
				const days = new Set<string>();
				for (let run = 0; run < 365; run++) {
					days.add(dayIn(zone, due));
					const next = followingRun({ kind: "daily", time }, zone, due, due + 5_000) ?? 0;
					assert.ok(next - due > 22 * 60 * MINUTE && next - due < 26 * 60 * MINUTE, `${zone} ${time} ${iso(due)}`);
					due = next;
				}
				assert.equal(days.size, 365, `${zone} ${time}: every day once`);
			}
	});
});

it("knows a day's end where the day is short", () => {
	assert.equal(iso(tomorrow(BERLIN, at("2026-03-29T12:00:00Z"))), "2026-03-29T22:00");
	assert.equal(iso(tomorrow("UTC", at("2026-02-28T00:00:00Z"))), "2026-03-01T00:00");
});

it("knows days and zones that aren't there", () => {
	assert.ok(isDay("2028-02-29") && !isDay("2026-02-29") && !isDay("2026-04-31"));
	assert.ok(isZone(BERLIN) && !isZone("Europe/Atlantis"));
});
