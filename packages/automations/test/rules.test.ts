// What happens to an automation from step to step, at times handed in.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type SessionAction as TheirAction, SessionActions as TheirActions } from "../../replies/contract.server.ts";
import { type PillAction as TheirPill, offered as theirs } from "../../replies/contract.web.ts";
import { inAnHour } from "../later.ts";
import { type SessionAction, SessionActions } from "../pills.server.ts";
import { offered, type PillAction } from "../pills.web.ts";
import {
	type Automation,
	begunIn,
	broughtNothing,
	changed,
	ended,
	isDue,
	LATE,
	made,
	NEVER,
	NOTHINGS,
	RuleError,
	sentAt,
	taken,
	takenByHand,
	turned,
	wakesAt,
} from "../rules.ts";

const at = (iso: string) => Date.parse(`${iso}Z`);
const NOON = at("2026-01-15T12:00:00");
const MORNING = at("2026-01-16T09:00:00");
const given = {
	prompt: "Look.",
	when: { kind: "daily", time: "09:00" },
	zone: "UTC",
	limit: 24,
	quiet: false,
} as const;
const daily: Automation = made(given, NOON);
const refuses = (key: string, act: () => unknown) =>
	assert.throws(act, (error) => error instanceof RuleError && error.key === key);

describe("a run that is due", () => {
	it("is taken once, with the next one's time already there", () => {
		assert.equal(taken(daily, "a", MORNING - 1), daily);
		const one = taken(daily, "a", MORNING + 3_000);
		assert.deepEqual(one.running, {
			id: "a",
			at: MORNING + 3_000,
			due: MORNING,
			late: false,
			session: null,
			sent: null,
			nothing: null,
		});
		assert.equal(one.due, at("2026-01-17T09:00:00"));
		assert.equal(taken(one, "b", MORNING + 4_000), one, "never two at once");
	});
	it("says it is late, and is one for all that were missed", () => {
		const back = at("2026-01-20T15:00:00");
		const one = taken(daily, "a", back);
		assert.equal(one.running?.late, true);
		assert.equal(one.due, at("2026-01-21T09:00:00"));
		const over = ended(one, "a", "done", "");
		assert.equal(over.last?.late, true);
		assert.equal(isDue(over, back + 60_000), false);
		assert.equal(taken(daily, "a", MORNING + LATE).running?.late, false);
	});
	it("waits for the one before it, then runs once", () => {
		const one = taken(daily, "a", MORNING);
		const next = at("2026-01-19T10:00:00");
		assert.equal(isDue(one, next), false);
		const second = taken(ended(one, "a", "done", ""), "b", next);
		assert.equal(second.running?.late, true);
		assert.equal(second.due, at("2026-01-20T09:00:00"));
	});
	it("is over for good after once", () => {
		const once = made({ ...given, when: { kind: "once", date: "2026-01-16", time: "09:00" } }, NOON);
		const over = ended(taken(once, "a", MORNING), "a", "done", "");
		assert.equal(over.due, null);
		assert.equal(wakesAt(over), NEVER);
	});
});

describe("the limit on runs a day", () => {
	const often = made({ ...given, when: { kind: "every", minutes: 5 }, limit: 2 }, NOON);
	const ran = (one: Automation, now: number) => ended(taken(one, String(now), now), String(now), "done", "");
	it("holds the rest back until the next day, as one run", () => {
		let one = ran(ran(often, NOON + 300_000), NOON + 600_000);
		one = taken(one, "c", NOON + 900_000);
		assert.equal(one.running, null);
		assert.equal(one.due, at("2026-01-16T00:00:00"));
		const next = taken(one, "d", at("2026-01-16T00:00:01"));
		assert.equal(next.running?.late, false);
		assert.equal(next.count, 1);
	});
	it("holds for Run now too", () => {
		let one: Automation = { ...daily, limit: 1 };
		one = ended(takenByHand(one, "a", NOON), "a", "done", "");
		assert.equal(one.due, MORNING, "its own time stays");
		refuses("limitReached", () => takenByHand(one, "b", NOON + 1));
		assert.ok(takenByHand(one, "b", at("2026-01-16T00:00:00")).running);
	});
});

it("keeps to the run it is told of", () => {
	const one = begunIn(taken(daily, "a", MORNING), "a", "s");
	assert.equal(sentAt(one, "b", 1), one);
	assert.equal(ended(one, "b", "done", ""), one);
	assert.equal(ended(one, "a", "failed", "Why").last?.session, "s");
	refuses("atWork", () => takenByHand(one, "b", MORNING));
	assert.equal(wakesAt(one), 0, "looked at until it is over");
});

it("lets only a quiet one's run under way in its session end with nothing new", () => {
	const one = begunIn(taken({ ...daily, quiet: true }, "a", MORNING), "a", "s");
	const place = { conversation: "1", entry: 7, after: 3 };
	const nothing = broughtNothing(one, "a", "s", place);
	assert.deepEqual(nothing.running?.nothing, place);
	assert.equal(broughtNothing(one, "b", "s", place).running?.nothing, null);
	assert.equal(broughtNothing(one, "a", "other", place).running?.nothing, null);
	assert.equal(broughtNothing({ ...one, quiet: false }, "a", "s", place).running?.nothing, null);
	assert.deepEqual(ended(nothing, "a", "done", "").nothings, [{ ...place, at: MORNING, session: "s" }]);
	assert.deepEqual(ended(nothing, "a", "failed", "Why").nothings, [], "a failure is none");
	assert.deepEqual(ended(nothing, "a", "failed", "Why").failures, ["a"]);
	assert.deepEqual(ended({ ...one, quiet: false }, "a", "failed", "Why").failures, []);
	const many = Array.from({ length: 30 }, (_, at) => ({ ...place, at, session: "s" }));
	assert.equal(ended({ ...nothing, nothings: many }, "a", "done", "").nothings.length, NOTHINGS);
	assert.equal(changed(one, { prompt: "Look twice." }, MORNING).quiet, true);
	assert.equal(changed(one, { quiet: false }, MORNING).due, one.due, "its time stays");
});

it("doesn't make up for what it missed while it was paused", () => {
	const off = turned(daily, false, NOON);
	assert.equal(isDue(off, MORNING), false);
	assert.equal(wakesAt(off), NEVER);
	assert.equal(turned(off, true, MORNING + 1).due, at("2026-01-17T09:00:00"));
	assert.ok(takenByHand(off, "a", NOON).running, "Run now works while it is paused");
});

it("keeps its time when only its words change", () => {
	assert.equal(changed(daily, { prompt: "Look twice." }, MORNING + 1).due, MORNING);
	const later = changed(turned(daily, false, NOON), { when: { kind: "daily", time: "13:00" } }, NOON);
	assert.equal(later.due, at("2026-01-15T13:00:00"));
	assert.equal(later.on, true);
});

it("refuses times that never come", () => {
	refuses("past", () => made({ ...given, when: { kind: "once", date: "2026-01-15", time: "09:00" } }, NOON));
	refuses("noDay", () => made({ ...given, when: { kind: "once", date: "2026-02-30", time: "09:00" } }, NOON));
	refuses("noZone", () => made({ ...given, zone: "Europe/Atlantis" }, NOON));
});

it("offers its pills as Replies declares them", () => {
	assert.deepEqual(SessionActions, TheirActions);
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const action: TheirAction = { id: "a", says: "It does.", fits: async () => true };
	const _ours: SessionAction = action;
	const pill: TheirPill = {
		id: "a",
		title: { namespace: "a", key: "a", params: [] },
		icon: () => null,
		use: () => undefined,
	};
	const ours: PillAction = pill;
	const _back: TheirPill = ours;
	const read = ([entry]: ReturnType<typeof theirs>) => [
		entry?.token.name,
		(entry?.component as unknown as (props: object) => unknown)({ children: (one: unknown) => one }),
	];
	assert.deepEqual(read(offered([ours])), read(theirs([pill])));
	assert.deepEqual(read(offered([ours])), ["a", pill]);
});

it("checks an hour from now, never sooner, over midnight too", () => {
	const at = (now: string) => inAnHour(Date.parse(now), "Asia/Ho_Chi_Minh");
	assert.deepEqual(at("2026-03-01T03:00:00Z"), { kind: "once", date: "2026-03-01", time: "11:00" });
	assert.deepEqual(at("2026-03-01T16:20:30Z"), { kind: "once", date: "2026-03-02", time: "00:21" });
});
