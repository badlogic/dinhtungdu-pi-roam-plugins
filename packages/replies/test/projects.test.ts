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
import { WorkStore as TheirStore } from "../../tasks/store.ts";
import { Choices, offFor, RowsV1, serveChoices } from "../choices.ts";
import { MyChoice, Replies } from "../contract.ts";
import { repliesPlugin } from "../plugin.ts";
import { WorkStore } from "../tasks.ts";
import { standingOf } from "../thread.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** What the test model answers each request for replies. */
const LIST = JSON.stringify({ key: null, replies: ["Commit it"] });
const turns = (on: boolean) =>
	callAnswer("codemode", { code: `return await tools.tung__replies__switch({ on: ${on} });` });

let t: TestServer | undefined;
let ann: PagePerson;
let tasksFolder: string;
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
	// Tasks is a plugin of the person's own, so that it can be turned off: one under test can't.
	const sharedRoot = await mkdtemp(join(tmpdir(), "replies-plugins-"));
	tasksFolder = join(sharedRoot, "tasks");
	await cp(at("../../tasks"), tasksFolder, {
		recursive: true,
		filter: (from) => !/node_modules|\/test$/.test(from.slice(at("../../tasks").length)),
	});
	t = await testServer({ plugins: [at("../"), at("../../worktrees/"), TEST_MODEL_PROVIDER], sharedRoot }, context);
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
		return (await until(held.suggested, () => true, within("the replies", ctx)))?.replies ?? null;
	});
};
const choose = (session: SessionId, on: boolean) =>
	asAnn(async (ctx) => (await ctx.get(MyChoice, {})).set({ session, on }, ctx));
/** The first a page of Ann's hears. */
const off = () =>
	asAnn(async (ctx) => [...(await until((await ctx.get(MyChoice, {})).off, () => true, within("the choice", ctx)))]);
const tasks = async (on: boolean) => {
	const { plugins } = (await server().host.registry(ServerRuntime, context)).value;
	const answer = await plugins.change({ kind: "switch", request: { plugins: ["tung.tasks"], on } }, context);
	assert.notEqual(answer.kind, "refused");
};

it("declares what Tasks tells as Tasks does", () => {
	assert.equal(JSON.stringify(WorkStore), JSON.stringify(TheirStore));
	assert.match(JSON.stringify(WorkStore), /"fingerprint":"[0-9a-f]+"/);
});

it("has a choice win over what holds at first, either way", () => {
	const [a, b, c] = ["a", "b", "c"] as SessionId[] as [SessionId, SessionId, SessionId];
	assert.deepEqual(offFor([], [a, b]), [a, b]);
	assert.deepEqual(offFor([{ session: a, on: true }], [a, b]), [b]);
	assert.deepEqual(offFor([{ session: a, on: false }], [a]), [a]);
	assert.deepEqual(
		offFor(
			[
				{ session: b, on: true },
				{ session: c, on: false },
			],
			[a],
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
		const close = JSON.stringify({ open: [], close: "Archive this session", replies: [], key: null });
		const { conversation, own } = await begin([close, "Done."]);
		const runtime = (await server().host.registry(ServerRuntime, context)).value;
		const [lead, session] = await asServer((ctx) =>
			Promise.all([standingOf(conversation, runtime, ctx), standingOf(own, runtime, ctx)]),
		);
		assert.match(lead.join(), /called "Shop".*one lasting conversation/);
		assert.match(session.join(), /called "Dark mode".*Nothing of its work is left/);
		assert.deepEqual(await say(own), ["Archive this session"]);
		await tasks(false);
		const from = Date.now();
		assert.deepEqual(await asServer((ctx) => standingOf(own, runtime, ctx)), session);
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
		await tasks(false);
		assert.deepEqual(await off(), []);
		assert.deepEqual(await say(conversation), ["Commit it"]);
		await tasks(true);
		t = await server().restart(context);
		assert.deepEqual(await off(), [conversation]);
		assert.equal(await say(conversation), null);
	});

	it("stay off while Tasks is loaded anew", async () => {
		const { conversation } = await begin();
		await asAnn(async (ctx) => {
			const seen: string[][] = [];
			const mine = await (await ctx.get(MyChoice, {})).off.watch(ctx);
			seen.push([...mine.value]);
			mine.start(async (call) => void (call.kind === "value" && seen.push([...call.value])));
			await appendFile(join(tasksFolder, "store.ts"), "\nexport const again = true;\n");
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

	it("go off for a page that is open as Tasks comes", async () => {
		const { conversation } = await begin();
		await tasks(false);
		await asAnn(async (ctx) => {
			const mine = await ctx.get(MyChoice, {});
			await until(mine.off, (now) => now.length === 0, within("none", ctx));
			await tasks(true);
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
