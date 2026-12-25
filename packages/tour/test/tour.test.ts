// A tour on a real server: asked for by a person whose page closes at once, made all the same, with every file in it.
import assert from "node:assert/strict";
import { appendFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	withCancel,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	owner as machineOwner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { TourHere } from "../contract.ts";
import { FILES, located, shop, TOUR } from "./shop.ts";

it("makes a tour of 24 files with the page gone, each file in one step, and says what changed since", async () => {
	const { folder, remove } = await shop();
	const t = await testServer(
		{ plugins: [fileURLToPath(new URL("../", import.meta.url)), TEST_MODEL_PROVIDER] },
		context,
	);
	try {
		const owner = await machineOwner(t, context);
		/** A session on the shop's folder, whose model answers `answer`. */
		const sessionWith = (answer: string) =>
			t.host.root(async (ctx) => {
				const things = await ctx.get(Things, {});
				const pi = await things.pi({}, ctx);
				const provider = await testModelProvider(t, { workspace: pi, by: owner, script: [answer] }, context);
				const { workspace } = await makeWorkspace(
					things,
					SessionWorkspace,
					{
						workspace: pi,
						name: "Apple Pay",
						input: {
							location: await located(ctx, pi, folder),
							model: { provider, model: ids.model("faux-1"), thinking: "off" },
						},
						by: { kind: "person", person: owner.person },
					},
					ctx,
				);
				return sessionOf(workspace);
			}, context);
		const conversationOf = (session: SessionId) =>
			t.host.root(async (ctx) => {
				const listed = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
				const { rows } = await until(listed.list, (now) => now.rows.length > 0, within("the agent", ctx));
				const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: rows[0]!.thing as never });
				return (await until(
					agent.main,
					(main) => main !== null,
					within("the conversation", ctx),
				)) as ConversationKey;
			}, context);
		const hereIn = (session: SessionId, conversation: ConversationKey) => async (ctx: Ctx<PiRoamPrincipal>) => {
			const tour = withTicks(await ctx.get(TourHere, { session, conversation }), "read", "send");
			assert.ok(tour !== undefined);
			return tour;
		};

		const session = await sessionWith(JSON.stringify(TOUR));
		const here = hereIn(session, await conversationOf(session));

		// Asked, and gone once the worker has the call.
		const { context: page, cancel } = withCancel(context);
		const client = await t.client(owner, page);
		await client.root(async (ctx) => (await here(ctx)).make({}, ctx), page);
		cancel(new Error("the page closed"));

		const again = await t.client(owner, context);
		const tour = await again.root(async (ctx) => {
			const now = await until((await here(ctx)).now, ({ making }) => making === null, within("the tour", ctx));
			assert.equal(now.problem, null);
			return now.tour;
		}, context);
		assert.ok(FILES.length >= 20);
		assert.deepEqual(tour?.steps.flatMap(({ files }) => files).sort(), FILES);
		assert.deepEqual(
			tour?.steps.map(({ title, files, rest }) => [title, files.length, rest]),
			[
				["What a wallet is", 3, false],
				["The cart's total follows", 3, false],
				["The button people see", 4, false],
				["Tests", 1, false],
				["", FILES.length - 11, true],
			],
		);

		const since = () => again.root(async (ctx) => (await here(ctx)).since({}, ctx), context);
		assert.deepEqual(await since(), []);
		await appendFile(join(folder, "src/cart/total.ts"), "// One more line.\n");
		await writeFile(join(folder, "src/new.ts"), "1\n");
		assert.deepEqual(await since(), ["src/cart/total.ts", "src/new.ts"]);

		// A model that only talks: no tour, and why.
		const talks = await sessionWith("I can't read this.");
		const there = hereIn(talks, await conversationOf(talks));
		const nothing = await again.root(async (ctx) => {
			const tour = await there(ctx);
			await tour.make({}, ctx);
			return until(tour.now, ({ making }) => making === null, within("the answer", ctx));
		}, context);
		assert.deepEqual(nothing, { tour: null, making: null, problem: { kind: "noSteps", why: "" } });
	} finally {
		await t.close(context);
		await remove();
	}
});
