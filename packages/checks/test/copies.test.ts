import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";
import { Drive as TheirDrive } from "../../drive/contract.server.ts";
import { Run as TheirRun } from "../../drive/contract.ts";
import { Origins as TheirOrigins } from "../../notify/contract.worker.ts";
import { TriedEntry } from "../contract.ts";
import { Drive, Run } from "../drive.ts";
import { ORIGINS, Origins } from "../notify.ts";

it("declares Drive's contract as it does, and the shape of a run", () => {
	assert.equal(JSON.stringify(Drive), JSON.stringify(TheirDrive));
	assert.match(JSON.stringify(Drive), /"fingerprint":"[0-9a-f]+"/);
	assert.deepEqual(Run, TheirRun);
});

it("asks a cheap model and reads the talk by the same files as packages/replies", async () => {
	for (const file of ["cheap.ts", "turns.ts"]) {
		const [ours, theirs] = await Promise.all(
			["../", "../../replies/"].map((folder) => readFile(new URL(folder + file, import.meta.url), "utf8")),
		);
		assert.equal(ours, theirs, file);
	}
});

it("tells Notify by the registry it declares whether the person waits for the answer", () => {
	assert.deepEqual(Origins, TheirOrigins);
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const ours: TheirOrigins = ORIGINS;
	const _back: Origins = ours;
	const of = (then: string) => ORIGINS.find(({ kind }) => kind === TriedEntry.kind)?.of({ then });
	assert.deepEqual(of("again"), { waits: false, asks: false, fails: true });
	assert.deepEqual(of("over"), { waits: true, asks: true, fails: true });
});
