// What Home hears of the automations: which it is told of, by the contract Studio declares.
import assert from "node:assert/strict";
import { it } from "node:test";
import {
	type HomeRow as TheirRow,
	type HomeSource as TheirSource,
	homeRows as theirs,
} from "../../studio/home-rows.ts";
import { type HomeRow, type HomeSource, homeRows } from "../at-home.ts";
import type { State } from "../contract.ts";
import { ownZone } from "../moments.ts";
import { homeStands, nextToday } from "../states.ts";
import { MINUTE, tomorrow } from "../when.ts";

const NOW = Date.now();
const NIGHT = tomorrow(ownZone(), NOW);
const last = { at: NOW - 60 * MINUTE, late: false, session: null, how: "failed", why: "" } as const;
const one = (more: Partial<State> = {}): State => ({
	...{ prompt: "", when: { kind: "daily", time: "09:00" }, zone: ownZone(), limit: 9, day: "", count: 0, on: true },
	...{ due: NIGHT - 1, running: null, last: null, quiet: false, nothings: [], failures: [] },
	...more,
});

it("tells Studio's Home by the contract it declares", () => {
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const source: TheirSource = () => null;
	const _back: HomeSource = source;
	const rows: readonly TheirRow[] = [] as readonly HomeRow[];
	const _same: readonly HomeRow[] = rows;
	const read = ({ token, component }: ReturnType<typeof theirs>) => [token.name, component];
	assert.deepEqual(read(homeRows("a", source)), read(theirs("a", source)));
});

it("needs the person where the last run failed, until it is paused, or for a day where no other comes", () => {
	assert.equal(homeStands(one({ last }), NOW), "failed");
	assert.equal(homeStands(one({ last: { ...last, how: "done" } }), NOW), undefined);
	assert.equal(homeStands(one({ last, on: false, due: null }), NOW), undefined);
	const once = { last, due: null } as const;
	assert.equal(homeStands(one(once), NOW), "failed");
	assert.equal(homeStands(one(once), NOW + 24 * 60 * MINUTE), undefined);
	const running = { at: NOW, late: false, session: null };
	assert.equal(homeStands(one({ last, running }), NOW), "running");
	assert.equal(homeStands(one({ running, quiet: true }), NOW), undefined, "a quiet one speaks for itself");
});

it("says of those that run today by the clock the next one", () => {
	const of = (name: string, more: Partial<State>) => ({ name, state: one(more) });
	const all = [
		of("late", { due: NIGHT - 1 }),
		of("first", { due: NIGHT - 2 }),
		of("failed", { due: NIGHT - 3, last }),
		of("often", { due: NIGHT - 3, when: { kind: "every", minutes: 15 } }),
		of("paused", { due: null, on: false }),
	];
	assert.equal(nextToday(all, NOW)?.name, "first");
	assert.equal(nextToday([of("tomorrow", { due: NIGHT + 1 })], NOW), undefined);
});
