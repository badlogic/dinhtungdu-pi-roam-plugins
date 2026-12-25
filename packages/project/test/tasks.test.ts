// The tasks on a real server with sessions of their own: a question that waits for an answer, a session that ends its
// turn without a word, and the lead, who hears of both.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	sessionOf,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { type Task, type TaskState, type TasksId, TasksKind } from "../contract.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const does = (code: string) => callAnswer("codemode", { code: `return await tools.tung__project__tasks__${code};` });

let t: TestServer;
let owner: PagePerson;
let project: WorkspaceId;
let list: TasksId;
beforeEach(async () => {
	t = await testServer({ plugins: [at("../"), at("../../worktrees/"), TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
});
afterEach(() => t?.close(context));

const asOwner = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
	(await t.client(owner, context)).root(fn, context);
/** A project whose sessions all answer by `script`, with a list in it. No repository: they work in its folder. */
const set = async (script: Parameters<typeof testModelProvider>[1]["script"]) => {
	const by = { kind: "person", person: owner.person } as const;
	await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const provider = await testModelProvider(t, { workspace: pi, by: owner, script }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		({ workspace: project } = await makeWorkspace(
			things,
			Project,
			{ workspace: pi, name: "Shop", input: { folder: "/tmp", model }, by },
			ctx,
		));
		({ thing: list } = await makeThing(things, TasksKind, { workspace: project, name: "Tasks", input: {}, by }, ctx));
	}, context);
};
const heldRun = (ctx: Ctx<PiRoamPrincipal>) =>
	ctx.get(TasksKind.contract, { workspace: project, thing: list }).then((held) => withTicks(held, "run"));
type Run = NonNullable<Awaited<ReturnType<typeof heldRun>>>;
const run = <T>(does: (list: Run, ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
	asOwner(async (ctx) => {
		const held = await heldRun(ctx);
		assert.ok(held !== undefined);
		return does(held, ctx);
	});
const task = (id: number, state: TaskState) =>
	asOwner(async (ctx) => {
		const held = await ctx.get(TasksKind.contract, { workspace: project, thing: list });
		const tasks = await until(
			held.tasks!,
			(now) => now.find((one) => one.id === id)?.state === state,
			within(`task ${id} ${state}`, ctx),
		);
		return tasks.find((one) => one.id === id) as Task;
	});
/** Who wrote what `session`'s agent answered last to. */
const lastAsker = (session: WorkspaceId) =>
	t.host.root(async (ctx) => {
		const control = await ctx.get(SessionControl, { session: sessionOf(session) });
		const { answers, state } = await control.answer({}, ctx);
		return { state, author: answers.at(-1)?.author };
	}, context);

describe("a task's session", () => {
	it("asks, waits for the answer, goes on with it, and what waited for the task begins", async () => {
		await set([
			does('need({ question: "Euro or dollar?" })'),
			"I need to know the currency.",
			does('finish({ note: "It shows euros." })'),
			"Done.",
		]);
		const ids = await run((held, ctx) =>
			held.add(
				{
					tasks: [
						{ title: "Show the total", brief: "In the cart." },
						{ title: "Test it", brief: "The total.", after: [1] },
					],
				},
				ctx,
			),
		);
		assert.deepEqual(ids, [1, 2]);
		await run((held, ctx) => held.set({ running: true }, ctx));
		const asking = await task(1, "needs");
		assert.equal(asking.note, "Euro or dollar?");
		assert.equal((await task(2, "waiting")).session, null);
		await run((held, ctx) => held.answer({ task: 1, text: "Euro." }, ctx));
		const done = await task(1, "done");
		assert.equal(done.note, "It shows euros.");
		assert.equal(done.session, asking.session);
		assert.notEqual((await task(2, "needs")).session, done.session);
	});

	it("is reminded once when it ends its turn without a word, then said to need someone", async () => {
		await set(["I looked around.", "Nothing more to say.", "Still here."]);
		await run((held, ctx) => held.add({ tasks: [{ title: "Fix it", brief: "The bug." }] }, ctx));
		await run((held, ctx) => held.set({ running: true }, ctx));
		const stuck = await task(1, "needs");
		assert.match(stuck.note, /without saying how it went/);
		assert.deepEqual((await lastAsker(stuck.session as WorkspaceId)).author, {
			kind: "plugin",
			plugin: "tung.project",
			name: "Tasks",
		});
	});

	it("waits to be looked at where finished work isn't to go on main by itself", async () => {
		await set([does('finish({ note: "There." })'), "Done."]);
		await run((held, ctx) => held.set({ lands: false, running: true }, ctx));
		await run((held, ctx) => held.add({ tasks: [{ title: "One", brief: "It." }] }, ctx));
		await task(1, "review");
		assert.deepEqual(await run((held, ctx) => held.land({ task: 1 }, ctx)), { landed: true });
		assert.equal((await task(1, "done")).note, "There.");
	});
});

it("opens a session that plans; its agent fills and starts the list, and hears when it has come to rest", async () => {
	// The lead's first step adds and starts; a task's session has the same script, where these add one more task at most.
	await set([
		callAnswer("codemode", {
			code: `
				const T = "tung__project__tasks__";
				const list = (await tools.pi__things__workspace__things({ kind: "tung__project__tasks" }))[0].thing;
				const { tasks } = await tools[T + "read"]({ tasks: list });
				if (tasks.length > 0) return await tools[T + "finish"]({ note: "Built." });
				const { added } = await tools[T + "add"]({ tasks: list, add: [{ title: "Build it", brief: "All of it." }] });
				await tools[T + "run"]({ tasks: list, running: true, atOnce: 1 });
				return added;`,
		}),
		"It is on the list.",
		"It is all there now.",
	]);
	const lead = await run((held, ctx) => held.plan({ wish: "A shop.\nWith a cart." }, ctx));
	const built = await task(1, "done");
	assert.equal(built.note, "Built.");
	assert.notEqual(built.session, lead);
	for (let tries = 0; ; tries++) {
		const { author, state } = await lastAsker(lead as WorkspaceId);
		if (state === "idle" && author?.kind === "plugin") {
			const text = await t.host.root(
				async (ctx) =>
					(
						await (await ctx.get(SessionControl, { session: sessionOf(lead as WorkspaceId) })).answer({}, ctx)
					).answers.at(-1)?.text,
				context,
			);
			if (text === "It is all there now.") break;
		}
		assert.ok(tries < 100, "the lead never heard");
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
});
