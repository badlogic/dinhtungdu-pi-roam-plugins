// What a try shows, how points stand, and what may be said and put down: nothing here needs a disk or a session.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { Seen, Step } from "../contract.ts";
import {
	cleaned,
	flawOf,
	type Kept,
	masked,
	pointsNow,
	resaid,
	tallyOf,
	tooMany,
	verdictOf,
	wholeOf,
} from "../points.ts";

const LOOK = { path: "/u/s/proof/a.png", width: 390, height: 844 };
const seen = (change: Partial<Seen> = {}): Seen => ({
	saw: "It is there",
	held: true,
	picture: null,
	film: "",
	read: "",
	...change,
});
const step = (change: Partial<Step> = {}): Step => ({ did: "Press Pay", ...seen(), before: null, ...change });
const tried = (change: Partial<Kept> = {}): Kept => ({
	point: 1,
	tree: "aaa",
	at: 1,
	by: "p" as SessionId,
	conversation: "",
	name: "Prover",
	machine: "m",
	why: "",
	steps: [step({ picture: LOOK })],
	...change,
});
const failing = [step({ held: false, saw: "Nothing happens" })];

describe("what a try shows", () => {
	it("is worked out from its steps, and is nothing without something to look at", () => {
		assert.equal(verdictOf({ why: "", steps: [] }), undefined);
		assert.equal(verdictOf({ why: "", steps: [step(), step()] }), undefined);
		assert.equal(verdictOf({ why: "", steps: [step(), step({ picture: LOOK })] }), "proven");
		assert.equal(verdictOf({ why: "", steps: [step({ read: "1 row" })] }), "proven", "what a program printed");
		assert.equal(verdictOf({ why: "", steps: [step({ picture: LOOK }), ...failing] }), "failed");
	});
	it("never counts what couldn't be checked as proven, and a failure on the way there as one", () => {
		assert.equal(verdictOf({ why: "It needs a real iPhone", steps: [step({ picture: LOOK })] }), "unchecked");
		assert.equal(verdictOf({ why: "It needs a real iPhone", steps: failing }), "failed");
	});
	it("of a mended fault went wrong before, by the same steps, on other files", () => {
		const both = (before: Partial<Seen>) => [step({ picture: LOOK, before: seen(before) })];
		const flaw = (steps: Step[], before: string | null | undefined) =>
			flawOf({ why: "", steps }, { tree: "now", before });
		assert.equal(flaw(both({ held: false }), "old"), "");
		assert.match(flaw(both({ held: true }), "old"), /went well too/);
		assert.match(flaw(both({ held: false }), "now"), /same as now/);
		assert.match(flaw(both({ held: false }), undefined), /no such commit/);
		assert.match(flaw(both({ held: false }), null), /which commit/);
		assert.match(flaw([step(), ...both({ held: false })], "old"), /each up to the one/);
		assert.equal(flaw([...both({ held: false }), step()], "old"), "", "where it failed nothing could follow");
		const mended = (steps: Step[], why = "") => flawOf({ why, steps }, { tree: "now", before: null, mends: true });
		assert.match(mended([step({ picture: LOOK })]), /first see it fail/);
		assert.equal(mended([step({ held: false })]), "", "still wrong is a failure without it");
		assert.equal(mended([], "It went well before too"), "");
		assert.match(flaw([step()], null), /nothing to look at/);
	});
});

describe("a point", () => {
	const said = [{ id: 1, text: "Someone can pay" }];
	const now = (tries: Kept[], tree = "aaa") => pointsNow(said, tries, tree)[0];
	it("is out of date once the files change, and counts again when they are back", () => {
		assert.equal(now([])?.standing, "untried");
		assert.equal(now([tried()])?.standing, "proven");
		assert.equal(now([tried()], "bbb")?.standing, "stale");
		assert.equal(now([tried()], "")?.standing, "stale", "files nobody knows");
		const both = [tried(), tried({ at: 2, tree: "bbb", steps: failing })];
		assert.deepEqual(
			[now(both)?.standing, now(both, "bbb")?.standing, now(both, "ccc")?.last?.at],
			["proven", "failed", 2],
		);
	});
	it("that couldn't be checked stays so for any files", () => {
		assert.equal(now([tried({ why: "It needs a real iPhone", steps: [] })], "bbb")?.standing, "unchecked");
	});
	it("that failed can't be left out or worded anew until it is proven", () => {
		const list = { points: said, next: 2 };
		const failed = [tried({ at: 5, steps: failing })];
		assert.match(
			(resaid(list, ["Someone can nearly pay"], failed) as { refused: string }).refused,
			/“Someone can pay” failed/,
		);
		const more = resaid(list, [" Someone  can pay", "The receipt comes", "The receipt comes"], failed);
		assert.deepEqual(more, { points: [...said, { id: 2, text: "The receipt comes" }], next: 3 });
		assert.deepEqual(resaid(list, ["Another"], [...failed, tried({ at: 6 })]), {
			points: [{ id: 2, text: "Another" }],
			next: 3,
		});
	});
	it("keeps its last tries only", () => {
		assert.deepEqual(
			tooMany([1, 2, 3, 4, 5, 6].map((at) => tried({ at }))).map(({ at }) => at),
			[2, 1],
		);
	});
});

it("says as a whole the worst there is, and all is well only when every point is proven", () => {
	const of = (...all: ("proven" | "failed" | "stale" | "untried" | "unchecked")[]) =>
		tallyOf(all.map((standing) => ({ standing })));
	assert.equal(wholeOf("none", of()), "none");
	assert.equal(wholeOf("passed", of()), "passed");
	assert.equal(wholeOf("none", of("proven", "proven")), "passed");
	assert.equal(wholeOf("passed", of("proven", "unchecked")), "unknown");
	assert.equal(wholeOf("unknown", of("proven")), "unknown");
	assert.equal(wholeOf("passed", of("proven", "stale", "untried")), "stale");
	assert.equal(wholeOf("passed", of("stale", "failed")), "failed");
	assert.equal(wholeOf("failed", of("proven")), "failed");
	assert.equal(wholeOf("running", of("failed")), "running");
});

it("leaves no password, key or cookie in what is kept", () => {
	const secrets = [
		"Authorization: Bearer abc.def-123",
		'{"password": "hunter2", "total": 3}',
		"DB_PASSWORD=hunter2 npm start",
		"set-cookie: sid=s%3Ahunter2; Path=/",
		"postgres://shop:hunter2@localhost/shop",
		"sk-ant-REDACTED",
		"-----BEGIN RSA PRIVATE KEY-----\nhunter2\n-----END RSA PRIVATE KEY-----",
	];
	for (const secret of secrets) assert.doesNotMatch(masked(secret), /hunter2|abc\.def/, secret);
	assert.equal(masked("orders\n 1 | paid | 83.00"), "orders\n 1 | paid | 83.00");
	assert.equal(masked('{"password": "hunter2", "total": 3}'), '{"password": "•••", "total": 3}');
	const [kept] = cleaned([step({ did: "Type password=hunter2", before: seen({ read: "token: hunter2" }) })]);
	assert.doesNotMatch(JSON.stringify(kept), /hunter2/);
});
