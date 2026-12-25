// The provider in a Pi: what every model provider keeps to, whose sessions it answers, and a session that works with it.
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { after, it } from "node:test";
import { BACKGROUND_CONTEXT as context, sessionOf } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { modelProviderCases, owner, type PagePerson, person, testServer } from "@earendil-works/pi-roam/v1/testing";
import { ClaudeProvider } from "../contract.ts";
import { call, text, told } from "./anthropic.ts";
import { make, press, ROOT, rest, type Server, say, session, shop } from "./pi.ts";
import { place, talked } from "./place.ts";
import { PNG, running } from "./rig.ts";

const kitPlaces: Awaited<ReturnType<typeof place>>[] = [];
after(() => {
	for (const one of kitPlaces) one.close();
});
modelProviderCases("Claude through the Agent SDK", async (t) => {
	const claude = await place(() => ({ blocks: [text("Hi.")] }));
	kitPlaces.push(claude);
	const server = await testServer({ plugins: [ROOT] }, context);
	t.after(() => server.close(context));
	const maker = await owner(server, context);
	const pi = await server.host.root(async (ctx: Server) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const reader = await person(server, { name: "Ann", in: [pi], role: "viewer" }, context);
	const outsider = await person(server, { name: "Bob" }, context);
	const provider = await make(server, maker);
	// Seen from a session: where its agents have it from.
	const workspace = await session(server, maker, provider, pi);
	const agent = { kind: "worker", session: sessionOf(workspace) } as const;
	const as = ({ person, name }: PagePerson) => ({ kind: "person", person, name }) as const;
	return {
		host: server.host,
		Kind: ClaudeProvider,
		workspace,
		provider: provider as never,
		maker: as(maker),
		reader: as(reader),
		outsider: as(outsider),
		agent,
	};
});

it(
	"does a job in a session: reads, edits, runs a command, sees a picture, and is told what came of each",
	{ timeout: 60_000 },
	async () => {
		const steps = [
			[
				text("I'll look."),
				call("toolu_1", "read", { path: "cart.txt" }),
				call("toolu_2", "read", { path: "dot.png" }),
			],
			[call("toolu_3", "edit", { path: "cart.txt", edits: [{ oldText: "one apple", newText: "two apples" }] })],
			[call("toolu_4", "bash", { command: "cat cart.txt; pwd" })],
			[text("Two apples now.")],
		];
		let step = 0;
		const claude = await place((body) => ({
			blocks: talked([body]).length === 0 ? [text("SUMMED UP")] : (steps[step++] ?? [text("Nothing.")]),
		}));
		const { folder, server, by, work } = await shop(PNG);
		try {
			await say(server, by, work, "Two apples, please");
			assert.equal(await readFile(join(folder, "cart.txt"), "utf8"), "two apples\n");
			const asked = talked(claude.server.asked);
			assert.equal(asked.length, 4);
			const last = told(asked[3]);
			assert.match(last[0] ?? "", /Two apples, please/);
			assert.match(last[2] ?? "", /toolu_1 -> .*one apple/s);
			assert.match(last[2] ?? "", /toolu_2 -> .*\[image\]/s);
			assert.match(last[6] ?? "", /two apples\n.*claude-agent-shop-/s);
			assert.ok(running(claude.top).length <= 1);
			// Pi sums the beginning up, and Claude goes on from that.
			await say(server, by, work, "Long words. ".repeat(12_000));
			await press(server, by, work, "configure");
			await rest(server, work);
			await say(server, by, work, "And pears?");
			const after = told(claude.server.asked.at(-1));
			assert.match(after.join("\n"), /SUMMED UP/);
			assert.doesNotMatch(after.join("\n"), /Two apples, please/);
			assert.match(after.at(-1) ?? "", /And pears\?/);
			assert.deepEqual(server.errors, []);
		} finally {
			await server.close(context);
			assert.deepEqual(running(claude.top), [], "nothing outlives Pi");
			claude.close();
			await rm(folder, { recursive: true, force: true });
		}
	},
);

it("answers only where nobody but an owner writes, and only an owner makes it", { timeout: 60_000 }, async () => {
	const claude = await place(() => ({ blocks: [text("Hi.")] }));
	const server = await testServer({ plugins: [ROOT] }, context);
	try {
		const by = await owner(server, context);
		const provider = await make(server, by);
		const pi = await server.host.root(async (ctx: Server) => (await ctx.get(Things, {})).pi({}, ctx), context);
		const work = await session(server, by, provider, pi);
		await say(server, by, work, "Hello");
		const before = claude.server.asked.length;
		assert.ok(before > 0);
		const ann = await person(server, { name: "Ann", in: [work] }, context);
		await say(server, by, work, "And now?");
		assert.equal(claude.server.asked.length, before);
		await assert.rejects(make(server, ann, work));
	} finally {
		await server.close(context);
		claude.close();
	}
});
