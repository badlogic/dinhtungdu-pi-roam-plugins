// With Limits on, a piece's session has the shorter limit for its commands, and the project's conversation Limits' own.
// Limits is no part Tasks needs: every other test here runs without it.
import assert from "node:assert/strict";
import { it } from "node:test";
import { world } from "./world.ts";

it("gives a piece's commands less time than a person's own session", { timeout: 45_000 }, async () => {
	const on = await world(["limits"]);
	try {
		const shop = await on.project("Shop");
		const asked = ["bash", { command: "echo ran", timeout: 1_000 }] as const;
		const came = await on.leave("Prices", asked, ["bash", { command: "echo ran" }]);
		const [begun, own] = await shop.lead(["start", { pieces: [{ title: "Prices", brief: "It." }] }], asked);
		assert.notEqual(begun?.ok, undefined, begun?.no);
		assert.match(own?.ok?.output ?? "", /ran/);
		const [long, usual] = await came();
		assert.match(long?.no ?? "", /15 minutes here at most/);
		assert.match(usual?.ok?.output ?? "", /ran/);
	} finally {
		await on.close();
	}
});
