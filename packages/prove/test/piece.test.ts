// A piece of a project's work, with the real Tasks and Worktrees: it is asked before it is done and on main, not after.
process.env.TASKS_GATHER_MS = "500";

import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { git, world } from "../../tasks/test/world.ts";

it("asks before a piece's work is on main, and lets it there after", async () => {
	const w = await world([fileURLToPath(new URL("../", import.meta.url))]);
	try {
		const shop = await w.project("Shop");
		const came = await w.leave(
			"Open",
			["bash", { command: "echo '<p>Open</p>' > index.html; git add -A; git commit -qm Open" }],
			["finish", { note: "It says that it is open." }],
			["bash", { command: "git log --format=%s main" }],
			["finish", { note: "It says so; nobody could try it." }],
		);
		await shop.lead(["start", { pieces: [{ title: "Open", brief: "Say that it is open." }] }]);
		const [, first, log, second] = await came();
		assert.match(first?.no ?? "", /have a fresh agent try to break it[\s\S]*Nothing of your `finish` was done/);
		assert.doesNotMatch(JSON.stringify(log), /Open/, "it isn't on main yet");
		assert.equal(second?.ok?.done, true, second?.no);
		assert.equal((await shop.piece(1, "done")).note, "It says so; nobody could try it.");
		assert.match(await git(shop.folder, "show", "main:index.html"), /Open/);
		const session = (await shop.tasks())[0]!.session!;
		await w.idle(session);
		const { answers } = await w.control(session, (held, ctx) => held.answer({ entries: 50 }, ctx));
		assert.equal(answers.length, 1, "and not once more as its turn ends");
	} finally {
		await w.close();
	}
});
