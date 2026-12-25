import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";
import { Checks as TheirChecks } from "../../checks/contract.server.ts";
import { Rules, Silences as TheirSilences } from "../../limits/contract.ts";
import { Origins as TheirOrigins } from "../../notify/contract.worker.ts";
import {
	ArchiveHolds as TheirHolds,
	SessionLines as TheirLines,
	OffAtFirst as TheirOff,
} from "../../replies/contract.server.ts";
import { Worktrees as Theirs } from "../../worktrees/contract.server.ts";
import { Checks } from "../checks.ts";
import { NewsEntry, WokeEntry } from "../contract.ts";
import { DetailLevel } from "../detail.ts";
import { LimitRules, Silences } from "../limits.ts";
import { ORIGINS, Origins } from "../notify.ts";
import { ArchiveHolds, OffAtFirst, SessionLines } from "../replies.ts";
import { Worktrees } from "../worktrees.ts";

it("declares the worktrees' and the checks' contracts as they do", () => {
	assert.equal(JSON.stringify(Worktrees), JSON.stringify(Theirs));
	assert.equal(JSON.stringify(Checks), JSON.stringify(TheirChecks));
	assert.equal(JSON.stringify(LimitRules), JSON.stringify(Rules));
	assert.equal(JSON.stringify(Silences), JSON.stringify(TheirSilences));
	assert.match(JSON.stringify(Checks), /"fingerprint":"[0-9a-f]+"/);
});

it("tells Replies by the registries it declares", () => {
	assert.deepEqual([SessionLines, OffAtFirst, ArchiveHolds], [TheirLines, TheirOff, TheirHolds]);
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const [lines, off]: [TheirLines, TheirOff] = [{ lines: async () => [] }, []];
	const [ours, ourOff]: [SessionLines, OffAtFirst] = [lines, off];
	const _back: [TheirLines, TheirOff] = [ours, ourOff];
	const holds: TheirHolds = { holds: async () => true };
	const _same: TheirHolds = holds satisfies ArchiveHolds;
});

it("tells Notify by the registry it declares, and whom an answer to each of its entries is for", () => {
	assert.deepEqual(Origins, TheirOrigins);
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const ours: TheirOrigins = ORIGINS;
	const _back: Origins = ours;
	const of = (kind: string, data: unknown = {}) => ORIGINS.find((one) => one.kind === kind)?.of(data);
	const news = (...what: string[]) => of(NewsEntry.kind, { lines: what.map((one) => ({ title: "Cart", what: one })) });
	assert.deepEqual(news("done"), { waits: true, asks: false, fails: true });
	assert.deepEqual(news("done", "needs"), { waits: true, asks: true, fails: true });
	assert.deepEqual(news("asks"), { waits: false, asks: false, fails: true });
	assert.deepEqual(of(WokeEntry.kind), { waits: false, asks: false, fails: true });
});

it("has the same way to end a run unsaid as the automations", async () => {
	for (const file of ["hush.ts"]) {
		const [ours, theirs] = await Promise.all(
			["../", "../../automations/"].map((folder) => readFile(new URL(folder + file, import.meta.url), "utf8")),
		);
		assert.equal(ours, theirs, file);
	}
});

it("reads the Detail level as Pi's transcript declares it", async () => {
	const pis = await readFile(
		new URL("../../../node_modules/@earendil-works/pi-roam/plugins/transcript/detail.ts", import.meta.url),
		"utf8",
	);
	const declared = /preference<Detail>\("detail", (\{[\s\S]*?\})\);/.exec(pis)?.[1]?.replace(/\s+/g, " ");
	assert.equal(declared, "{ version: 1, schema: oneOf(1, 2, 3, 4), default: 2, }");
	assert.equal(DetailLevel.name, "pi.transcript.detail");
});
