// What this plugin has the same as another is the same there.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";

it("has the same quiet line and the same way to end a run unsaid as the tasks", async () => {
	for (const file of ["quiet-line.tsx", "quiet-line.module.css", "hush.ts"]) {
		const [ours, theirs] = await Promise.all(
			["../", "../../tasks/"].map((folder) => readFile(new URL(folder + file, import.meta.url), "utf8")),
		);
		assert.equal(ours, theirs, file);
	}
});
