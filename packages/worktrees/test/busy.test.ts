// While the agent works its copy is neither begun nor deleted by a person's press; another plugin may begin one.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { it } from "node:test";
import { until } from "@earendil-works/pi-roam/v1";
import { callAnswer, within } from "@earendil-works/pi-roam/v1/testing";
import { Worktrees } from "../contract.server.ts";
import { Worktree } from "../contract.ts";
import { comes, openServer } from "./shop.ts";

it("leaves the files alone while the agent works on them", async () => {
	const {
		root,
		pi,
		session: open,
		say,
		asOwner,
		asServer,
		close,
	} = await openServer([
		callAnswer("bash", { command: "touch started; while [ ! -f go ]; do sleep 0.1; done" }),
		"Done.",
		callAnswer("bash", { command: "touch started; while [ ! -f go ]; do sleep 0.1; done" }),
		"Done.",
	]);
	try {
		const session = await open(pi);
		const ask = (does: "begin" | "leave") =>
			asOwner(async (ctx) => (await ctx.get(Worktree, { session }))[does]({}, ctx));
		const nameNow = () =>
			asOwner(async (ctx) => {
				const now = await until(
					(await ctx.get(Worktree, { session })).now,
					() => true,
					within("the worktree", ctx),
				);
				return now?.name ?? "";
			});
		await say(session, "Look at the cart.");
		await comes("the agent at work", () => existsSync(join(root, "started")));
		await assert.rejects(ask("begin"), /working/);
		assert.equal(await nameNow(), "");
		await writeFile(join(root, "go"), "");
		await comes("a copy, once it is done", () =>
			ask("begin").then(
				() => true,
				() => false,
			),
		);
		const copy = join(dirname(root), ".worktrees/shop", await nameNow());
		await say(session, "And now here.");
		await comes("the agent at work in it", () => existsSync(join(copy, "started")));
		await assert.rejects(ask("leave"), /working/);
		assert.ok(existsSync(join(copy, "started")));
		await writeFile(join(copy, "go"), "");
		await comes("it gone, once the agent is done", () =>
			ask("leave").then(
				() => true,
				() => false,
			),
		);
		assert.equal(existsSync(copy), false);
		// Another plugin's own call isn't kept waiting by it.
		const made = await asServer(async (ctx) => (await ctx.get(Worktrees, {})).begin({ session }, ctx));
		assert.equal(made.made, true);
	} finally {
		await close();
	}
});
