// The replies in a project's own conversation, on a real server with packages/tasks: off until a person turns them on,
// their choice kept over a restart, and no model asked while they are off. Elsewhere, and without packages/tasks, on.
import assert from "node:assert/strict";
import { appendFile, cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	createHost,
	defineFacet,
	method,
	obj,
	openStore,
	PersonId,
	type PiRoamPrincipal,
	Server,
	SessionId,
	sessionOf,
	sqliteBackend,
	ThingsList,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	callerKey,
	makeWorkspace,
	openNodeSqliteDatabase,
	ServerRuntime,
	Things,
} from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner,
	type PagePerson,
	ROOT_CONVERSATION,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { TasksKind } from "../../tasks/contract.ts";
import { Choices, offFor, RowsV1, serveChoices } from "../choices.ts";
import { SessionLines } from "../contract.server.ts";
import { MyChoice, Replies } from "../contract.ts";
import { repliesPlugin } from "../plugin.ts";
import { standingOf } from "../thread.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** What the test model answers each request for replies. */
const LIST = JSON.stringify({ key: null, replies: ["Commit it"] });
const turns = (on: boolean) =>
	callAnswer("codemode", { code: `return await tools.tung__replies__switch({ on: ${on} });` });

let t: TestServer | undefined;
let ann: PagePerson;
let folder: (plugin: string) => string;
afterEach(async () => {
	const errors = t?.errors;
	await t?.close(context);
	t = undefined;
	assert.deepEqual(errors ?? [], []);
});
const server = () => {
	assert.ok(t);
	return t;
};
const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => server().host.root(fn, context);
const asAnn = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
	(await server().client(ann, context)).root(fn, context);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A project of Ann's with its conversation, and a session of its own beside that. */
const begin = async (script: readonly string[] = [LIST, "Done.", "Done again.", "And again.", "More.", "Last."]) => {
	// Both are plugins of the person's own, so that each can be turned off: one under test can't.
	const sharedRoot = await mkdtemp(join(tmpdir(), "replies-plugins-"));
	for (const name of ["tasks", "replies"])
		await cp(at(`../../${name}`), join(sharedRoot, name), {
			recursive: true,
			filter: (from) => !/node_modules|\/test$/.test(from.slice(at(`../../${name}`).length)),
		});
	folder = (name) => join(sharedRoot, name);
	t = await testServer({ plugins: [at("../../worktrees/"), TEST_MODEL_PROVIDER], sharedRoot }, context);
	ann = await owner(t, context);
	const { project, own } = await asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const provider = await testModelProvider(server(), { workspace: pi, by: ann, script }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const by = { kind: "person", person: ann.person } as const;
		const { workspace: project } = await makeWorkspace(
			things,
			Project,
			{ workspace: pi, name: "Shop", input: { folder: "/tmp", model }, by },
			ctx,
		);
		const { workspace: own } = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: project, name: "Dark mode", input: {}, by },
			ctx,
		);
		return { project, own: sessionOf(own) };
	});
	return { conversation: await talk(project), own };
};
const talk = async (workspace: WorkspaceId) => {
	const thing = await asServer(async (ctx) => {
		const lists = await ctx.get(ThingsList, { workspace, kind: TasksKind.name, from: "" });
		const { rows } = await until(lists.list, (now) => now.rows.length > 0, within("the project's work", ctx));
		return rows[0]?.thing as never;
	});
	return asAnn(async (ctx) => {
		const held = withTicks(await ctx.get(TasksKind.contract, { workspace, thing }), "run");
		assert.ok(held);
		return sessionOf(await held.talk({}, ctx));
	});
};
const answers = (session: SessionId) =>
	asServer(
		async (ctx) => (await (await ctx.get(SessionControl, { session })).answer({ entries: 60 }, ctx)).answers.length,
	);
/** Ann says something, and the agent has answered: the replies suggested then, once a model asked for them has answered too. */
const say = async (session: SessionId) => {
	const before = await answers(session);
	const author = { kind: "person", person: ann.person, name: ann.name } as const;
	await asServer(async (ctx) =>
		(await ctx.get(SessionControl, { session })).send(
			{ text: "Go on.", author, requestId: crypto.randomUUID() },
			ctx,
		),
	);
	for (let tries = 0; (await answers(session)) === before; tries++) {
		assert.ok(tries < 200, "the agent answers");
		await pause(50);
	}
	await pause(1_000);
	return asAnn(async (ctx) => {
		const held = await ctx.get(Replies, { session, conversation: ROOT_CONVERSATION as ConversationKey });
		assert.ok(held.suggested, "Ann may write there");
		return (
			(await until(held.suggested, () => true, within("the replies", ctx)))?.steps.map((step) =>
				step.kind === "say" ? step.text : step.action,
			) ?? null
		);
	});
};
const choose = (session: SessionId, on: boolean) =>
	asAnn(async (ctx) => (await ctx.get(MyChoice, {})).set({ session, on }, ctx));
/** The first a page of Ann's hears. */
const off = () =>
	asAnn(async (ctx) => [...(await until((await ctx.get(MyChoice, {})).off, () => true, within("the choice", ctx)))]);
const turn = async (plugin: "tasks" | "replies", on: boolean) => {
	const { plugins } = (await server().host.registry(ServerRuntime, context)).value;
	const answer = await plugins.change({ kind: "switch", request: { plugins: [`tung.${plugin}`], on } }, context);
	assert.notEqual(answer.kind, "refused");
};

it("has a choice win over what holds at first, either way", () => {
	const [a, b, c] = ["a", "b", "c"] as SessionId[] as [SessionId, SessionId, SessionId];
	const atFirst = [{ session: a }, { session: b }];
	assert.deepEqual(offFor([], atFirst), [a, b]);
	assert.deepEqual(offFor([{ session: a, on: true }], atFirst), [b]);
	assert.deepEqual(offFor([{ session: a, on: false }], [{ session: a }]), [a]);
	assert.deepEqual(
		offFor(
			[
				{ session: b, on: true },
				{ session: c, on: false },
			],
			[{ session: a }],
		),
		[a, c],
	);
});

describe("the replies in a project's conversation", () => {
	it("are off with no model asked, and on in the session beside it", async () => {
		const { conversation, own } = await begin();
		assert.deepEqual(await off(), [conversation]);
		assert.equal(await say(conversation), null);
		assert.deepEqual(await say(own), ["Commit it"]);
	});

	it("stay on once turned on, and off once turned off, over a restart", async () => {
		const { conversation } = await begin();
		await choose(conversation, true);
		assert.deepEqual(await off(), []);
		assert.deepEqual(await say(conversation), ["Commit it"]);
		t = await server().restart(context);
		assert.deepEqual(await off(), []);
		assert.deepEqual(await say(conversation), ["Commit it"]);
		await choose(conversation, false);
		t = await server().restart(context);
		assert.deepEqual(await off(), [conversation]);
		assert.equal(await say(conversation), null);
	});

	it("know where a thread stands, also while Tasks is off", async () => {
		const close = JSON.stringify({ open: [], close: null, replies: [], key: null });
		const { conversation, own } = await begin([close, "Done."]);
		const standing = async (session: SessionId) => {
			const known = (await server().host.registry(SessionLines, context)).value;
			return asServer((ctx) => standingOf(session, known, ctx));
		};
		const [lead, session] = await Promise.all([standing(conversation), standing(own)]);
		assert.match(lead.join(), /called "Shop".*one lasting conversation/);
		assert.match(session.join(), /called "Dark mode".*Nothing of its work is left/);
		assert.deepEqual(await say(own), ["tung.replies.archive"]);
		// A project's conversation is never over, whatever the model says.
		await choose(conversation, true);
		assert.equal(await say(conversation), null);
		await turn("tasks", false);
		const from = Date.now();
		assert.deepEqual(await standing(own), session);
		assert.ok(Date.now() - from < 2_000, "nothing waits for what isn't there");
	});

	it("are turned on by the agent, for the person who asks", async () => {
		const { conversation } = await begin([LIST, turns(true), "They are on.", "Done."]);
		assert.equal(await say(conversation), null);
		assert.deepEqual(await say(conversation), ["Commit it"]);
		assert.deepEqual(await off(), []);
	});

	it("are off in one that was there before, and as anywhere while Tasks is off", async () => {
		const { conversation } = await begin();
		await turn("tasks", false);
		assert.deepEqual(await off(), []);
		assert.deepEqual(await say(conversation), ["Commit it"]);
		await turn("tasks", true);
		t = await server().restart(context);
		assert.deepEqual(await off(), [conversation]);
		assert.equal(await say(conversation), null);
	});

	for (const [plugin, file] of [
		["tasks", "store.ts"],
		["replies", "choices.ts"],
	] as const)
		it(`stay off while ${plugin} is loaded anew`, async () => {
			const { conversation } = await begin();
			await asAnn(async (ctx) => {
				const seen: string[][] = [];
				const mine = await (await ctx.get(MyChoice, {})).off.watch(ctx);
				seen.push([...mine.value]);
				mine.start(async (call) => void (call.kind === "value" && seen.push([...call.value])));
				await appendFile(join(folder(plugin), file), "\nexport const again = true;\n");
				await until(server().plugins, ({ dirty }) => dirty.length > 0, within("the edit", ctx));
				const { record } = await server().apply(context);
				assert.match(JSON.stringify(record.steps), /"host":"server","failed":\[\]/);
				await pause(1_000);
				assert.ok(
					seen.every((now) => now.join() === conversation),
					JSON.stringify(seen),
				);
			});
			assert.deepEqual(await off(), [conversation]);
			assert.equal(await say(conversation), null);
		});

	it("are off as before once the plugin was off and on again, and what others say of a session waits unread", async () => {
		const { conversation } = await begin();
		await turn("replies", false);
		await turn("replies", true);
		assert.deepEqual(await off(), [conversation]);
		assert.equal(await say(conversation), null);
	});

	it("go off for a page that is open as Tasks comes", async () => {
		const { conversation } = await begin();
		await turn("tasks", false);
		await asAnn(async (ctx) => {
			const mine = await ctx.get(MyChoice, {});
			await until(mine.off, (now) => now.length === 0, within("none", ctx));
			await turn("tasks", true);
			await until(mine.off, (now) => now.includes(conversation), within("the conversation", ctx));
		});
	});
});

it("reads what was turned off before a choice could say on", async () => {
	const key = { person: "ann" as PersonId, session: "s" as SessionId };
	const Old = repliesPlugin.local("choices", {
		version: 1,
		params: {},
		members: { off: method(obj({ person: PersonId, session: SessionId })) },
	});
	const old = defineFacet((host) => {
		host.serve(Old, (_params, self) => {
			const rows = self.table(RowsV1);
			return {
				off: (row, ctx) =>
					self.tx(async (tx) => {
						tx.put(rows, { ...row, at: 7 });
						return null;
					}, ctx),
			};
		});
	});
	const path = join(await mkdtemp(join(tmpdir(), "replies-")), "store.db");
	for (const facet of [old, defineFacet((host) => serveChoices(host))]) {
		const store = await openStore(sqliteBackend(await openNodeSqliteDatabase(path)), context);
		const host = createHost<PiRoamPrincipal>({
			address: Server(),
			principal: { kind: "server" },
			principalKey: callerKey,
			store,
			// Nobody here says which sessions are removed.
			onError: (error) => assert.equal(error.kind, "registry_undeclared"),
		});
		try {
			await host.load([{ name: "replies", facet }], context);
			if (facet === old) await (await host.get(Old, {}, context)).off(key, context);
			else {
				const { rows } = await host.get(Choices, {}, context);
				const { items } = await rows.of.page({ person: key.person }, 5, context);
				assert.deepEqual(items, [{ ...key, on: false, at: 7 }]);
			}
		} finally {
			await host.close(context);
			await store.close(context);
		}
	}
});
