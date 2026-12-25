// A project's work on a real server with sessions of its own: small work that begins at once, a question, a stop, a
// session that ends its turn without a word, and the conversation, which hears what matters.
process.env.TASKS_GATHER_MS = "3000";

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	sessionOf,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN, SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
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
import { isDue } from "../../titles/title.ts";
import { HomeView, type Task, type TaskState, type TasksId, TasksKind } from "../contract.ts";
import { Crew } from "../crew.ts";
import { tasksPlugin } from "../plugin.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const SEEN = join(tmpdir(), `tasks-seen-${process.pid}.json`);

let t: TestServer;
let owner: PagePerson;
let project: WorkspaceId;
let list: TasksId;
let conversation: WorkspaceId;
beforeEach(async () => {
	t = await testServer({ plugins: [at("../"), at("../../worktrees/"), TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
});
afterEach(() => t?.close(context));

const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> => t.host.root(fn, context);
const asOwner = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
	(await t.client(owner, context)).root(fn, context);

/**
 * A step every session of the project takes: the conversation starts `titles` the first time, a piece does `piece`.
 * They tell themselves apart by the first word a piece's session may say of itself, which the conversation may not.
 */
const step = (titles: readonly (string | { title: string; after: number[] })[], piece: string) =>
	callAnswer("codemode", {
		code: `
			const T = "tung__tasks__list__";
			const { tasks } = await tools[T + "read"]({});
			if (tasks.length === 0)
				return await tools[T + "start"]({ pieces: ${JSON.stringify(titles.map((one) => ({ ...(typeof one === "string" ? { title: one } : one), brief: "It." })))} });
			const { session } = await tools.pi__sessions__session__config({}).then(async ({ name }) => ({ session: name }));
			if (session === "Shop") return "nothing";
			${piece}`,
	});
const does = (code: string) =>
	`return await tools[T + ${JSON.stringify(code.split("(")[0])}](${code.slice(code.indexOf("(") + 1)};`;

/** A project whose sessions all answer by `script`; its folder is in no repository. Its conversation is told to begin. */
const begin = async (script: Parameters<typeof testModelProvider>[1]["script"], settings = {}) => {
	await asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const provider = await testModelProvider(t, { workspace: pi, by: owner, script }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const by = { kind: "person", person: owner.person } as const;
		({ workspace: project } = await makeWorkspace(
			things,
			Project,
			{ workspace: pi, name: "Shop", input: { folder: "/tmp", model }, by },
			ctx,
		));
		// Its work and its home come by themselves.
		const lists = await ctx.get(ThingsList, { workspace: project, kind: TasksKind.name, from: "" });
		const made = await until(lists.list, ({ rows }) => rows.length > 0, within("the project's work", ctx));
		list = made.rows[0]?.thing as TasksId;
		const place = await ctx.get(Workspace, { workspace: project });
		await until(place.info, ({ opensWith }) => opensWith !== null, within("the project's home", ctx));
		assert.deepEqual(place.info.value.opensWith, { kind: "view", view: HomeView });
	});
	conversation = await run(async (held, ctx) => {
		await held.set(settings, ctx);
		return held.talk({}, ctx);
	});
	assert.equal(await run((held, ctx) => held.talk({}, ctx)), conversation, "one conversation");
	await asServer(async (ctx) => {
		await (await ctx.get(SessionControl, { session: sessionOf(conversation) })).send(
			{ text: "Go.", author: { kind: "plugin", plugin: tasksPlugin.name, name: "Test" }, requestId: "go" },
			ctx,
		);
	});
};
const say = async (session: WorkspaceId, text: string, ctx: Ctx<PiRoamPrincipal>) =>
	(await ctx.get(SessionControl, { session: sessionOf(session) })).send(
		{ text, author: { kind: "plugin", plugin: tasksPlugin.name, name: "Test" }, requestId: crypto.randomUUID() },
		ctx,
	);
const heldRun = (ctx: Ctx<PiRoamPrincipal>) =>
	ctx.get(TasksKind.contract, { workspace: project, thing: list }).then((held) => withTicks(held, "run"));
type Run = NonNullable<Awaited<ReturnType<typeof heldRun>>>;
const run = <T>(act: (list: Run, ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
	asOwner(async (ctx) => {
		const held = await heldRun(ctx);
		assert.ok(held !== undefined);
		return act(held, ctx);
	});
const piece = (id: number, state: TaskState) =>
	asOwner(async (ctx) => {
		const held = await ctx.get(TasksKind.contract, { workspace: project, thing: list });
		const tasks = await until(
			held.tasks!,
			(now) => now.find((one) => one.id === id)?.state === state,
			within(`piece ${id} ${state}`, ctx),
		);
		return tasks.find((one) => one.id === id) as Task;
	});
/** The newest answers in `session`, with who each answered to. */
const answers = (session: WorkspaceId) =>
	asServer(async (ctx) =>
		(await ctx.get(SessionControl, { session: sessionOf(session) })).answer({ entries: 40 }, ctx),
	);
const quiet = async (session: WorkspaceId, count: number) => {
	for (let tries = 0; tries < 150; tries++) {
		const now = await answers(session);
		if (now.state === "idle" && now.answers.length >= count) return now.answers;
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
	throw new Error(`${count} answers never came: ${JSON.stringify(await answers(session))}`);
};

it("shows the sessions a person began on their own beside the project's pieces, to the page and to the conversation", async () => {
	await begin([
		step(["One"], 'await tools.bash({ command: "sleep 20" });'),
		"Began.",
		callAnswer("codemode", {
			code: `
				const { others } = await tools.tung__tasks__list__read({});
				await tools.write({ path: ${JSON.stringify(SEEN)}, content: JSON.stringify(others) });`,
		}),
		"Seen.",
	]);
	const working = await piece(1, "working");
	await quiet(conversation, 1);
	const own = await asServer(async (ctx) => {
		const { workspace } = await makeWorkspace(
			await ctx.get(Things, {}),
			SessionWorkspace,
			{ workspace: project, name: "My own", input: {}, by: { kind: "person", person: owner.person } },
			ctx,
		);
		await say(workspace, "Sleep.", ctx);
		return workspace;
	});
	const rows = await asOwner(async (ctx) => {
		const children = await ctx.get(Workspace, { workspace: project });
		const now = await until(
			children.children,
			({ rows }) =>
				rows.some(
					(row) =>
						row.workspace === own && row.presence.kind === "present" && row.presence.attention === "working",
				),
			within("the own session at work", ctx),
		);
		return now.rows.length;
	});
	assert.equal(rows, 3);
	await asServer((ctx) => say(conversation, "What is going on?", ctx));
	await quiet(conversation, 2);
	const [other, ...more] = JSON.parse(await readFile(SEEN, "utf8"));
	assert.deepEqual(more, []);
	assert.equal(other.session, own);
	assert.equal(other.state, "working");
	assert.notEqual(working.session, own);
});

it("goes on with a session the person began and left, instead of beginning a second", async () => {
	await begin([
		callAnswer("codemode", {
			code: `
				const T = "tung__tasks__list__";
				const { name } = await tools.pi__sessions__session__config({});
				if (name === "Shop") {
					const [other] = (await tools[T + "read"]({})).others.filter((one) => one.state === "idle");
					if (other === undefined) return "none";
					return await tools[T + "take"]({ session: other.session, text: "Finish it." });
				}
				if ((await tools[T + "read"]({})).tasks.length > 0) return await tools[T + "finish"]({ note: "Finished." });`,
		}),
		"Fine.",
		callAnswer("codemode", {
			code: `
				const T = "tung__tasks__list__";
				const { name } = await tools.pi__sessions__session__config({});
				const { tasks, others } = await tools[T + "read"]({});
				if (name !== "Shop") return tasks.length > 0 ? await tools[T + "finish"]({ note: "Finished." }) : 0;
				if (tasks.length === 0) return await tools[T + "take"]({ session: others[0].session, text: "Finish it." });`,
		}),
		"Fine.",
		"Fine.",
	]);
	await quiet(conversation, 1);
	const own = await asServer(async (ctx) => {
		const { workspace } = await makeWorkspace(
			await ctx.get(Things, {}),
			SessionWorkspace,
			{ workspace: project, name: "Half done", input: {}, by: { kind: "person", person: owner.person } },
			ctx,
		);
		await say(workspace, "Begin.", ctx);
		return workspace;
	});
	await quiet(own, 1);
	await asServer((ctx) => say(conversation, "Go on with what I left.", ctx));
	const done = await piece(1, "done");
	assert.equal(done.session, own);
	assert.equal(done.title, "Half done");
	assert.equal(done.note, "Finished.");
});

describe("a piece of a project's work", () => {
	it("begins without a yes when it is small, asks, and goes on with the person's answer", async () => {
		await begin([
			step(["Show the total"], does('need({ question: "Euro or dollar?", options: ["Euro", "Dollar"] })')),
			"Asked.",
			step([], does('finish({ note: "It shows euros." })')),
			"Done.",
			"Fine.",
		]);
		const asking = await piece(1, "needs");
		assert.equal(asking.note, "Euro or dollar?");
		assert.deepEqual(asking.options, ["Euro", "Dollar"]);
		await run((held, ctx) => held.answer({ task: 1, text: "Euro" }, ctx));
		const done = await piece(1, "done");
		assert.equal(done.note, "It shows euros.");
		assert.equal(done.session, asking.session);
		const [, second] = await quiet(done.session as WorkspaceId, 2);
		assert.equal(second?.author?.kind, "person");
		// The conversation: its own start, then the question and the end, each heard once.
		const heard = await quiet(conversation, 2);
		assert.ok(heard.length <= 3);
	});

	it("waits for a yes when there are more than two and a person wants to be asked", async () => {
		await begin([step(["A", "B", "C"], does('finish({ note: "There." })')), "Done.", "Fine.", "Fine."], {
			asks: true,
		});
		await piece(3, "proposed");
		await run((held, ctx) => held.start({ task: 1 }, ctx));
		await piece(1, "done");
		assert.equal((await piece(2, "proposed")).session, null);
		await run((held, ctx) => held.start({ task: null }, ctx));
		await piece(2, "done");
		await piece(3, "done");
	});

	it("keeps what is said to it before it begins, and begins with all of it", async () => {
		await begin([
			step(
				["First", { title: "Second", after: [1] }],
				`await tools.bash({ command: "sleep 4" }); ${does('finish({ note: "There." })')}`,
			),
			"Done.",
			"Fine.",
		]);
		await piece(1, "working");
		// A person says something, then the conversation; and a stop in between is no reason to lose it.
		await run((held, ctx) => held.answer({ task: 2, text: "In euro." }, ctx));
		await run((held, ctx) => held.stop({ task: 2 }, ctx));
		await piece(2, "stopped");
		await asServer(async (ctx) => {
			const crew = await ctx.get(Crew, { list });
			await crew.tell({ workspace: project, task: 2, text: "Keep it short.", by: null, when: "now" }, ctx);
		});
		const waiting = await piece(2, "waiting");
		assert.equal(waiting.session, null);
		assert.deepEqual(
			waiting.said.map(({ text }) => text),
			["In euro.", "Keep it short."],
		);
		assert.notEqual(waiting.said[0]?.by, "", "whose words they are");
		const done = await piece(2, "done");
		const heard = await asOwner(async (ctx) => {
			const held = await ctx.get(AgentConversation, {
				session: sessionOf(done.session as WorkspaceId),
				conversation: ROOT_MAIN,
			});
			const view = await until(
				held.view!,
				(now) => JSON.stringify(now ?? "").includes("Keep it short."),
				within("its words", ctx),
			);
			return JSON.stringify(view);
		});
		assert.ok(heard.indexOf("In euro.") >= 0 && heard.indexOf("In euro.") < heard.indexOf("Keep it short."));
	});

	it("still waits for the person's yes when something is said to it", async () => {
		await begin([step(["A", "B", "C"], does('finish({ note: "There." })')), "Done.", "Fine.", "Fine."], {
			asks: true,
		});
		await piece(1, "proposed");
		await run((held, ctx) => held.answer({ task: 1, text: "In euro." }, ctx));
		await new Promise((resolve) => setTimeout(resolve, 1_000));
		const still = await piece(1, "proposed");
		assert.equal(still.session, null);
		assert.equal(still.said[0]?.text, "In euro.");
	});

	it("stops, says nothing of it to the conversation, and goes on when told to", async () => {
		await begin([
			step(["Long"], 'await tools.bash({ command: "sleep 30" });'),
			"Began.",
			step([], does('finish({ note: "There." })')),
			"Done.",
			"Fine.",
		]);
		const working = await piece(1, "working");
		await quiet(conversation, 1);
		await new Promise((resolve) => setTimeout(resolve, 1_000));
		await run((held, ctx) => held.stop({ task: null }, ctx));
		await piece(1, "stopped");
		await new Promise((resolve) => setTimeout(resolve, 5_000));
		assert.equal((await answers(conversation)).answers.length, 1, "nothing heard of the stop");
		assert.equal((await piece(1, "stopped")).note, "");
		await run((held, ctx) => held.goOn({ task: 1 }, ctx));
		assert.equal((await piece(1, "working")).session, working.session);
	});

	it("is reminded once when its turn ends without a word, then waits on the person", async () => {
		await begin([step(["Fix it"], "return 1;"), "I looked around.", "Nothing more.", "Still here."]);
		const stuck = await piece(1, "needs");
		assert.match(stuck.note, /without saying how it went/);
	});

	it("waits to be pushed where finished work isn't to go on main by itself", async () => {
		await begin([step(["One"], does('finish({ note: "There." })')), "Done.", "Fine."], { lands: false });
		await piece(1, "review");
		assert.deepEqual(await run((held, ctx) => held.land({ task: 1 }, ctx)), { landed: true });
		assert.equal((await piece(1, "done")).note, "There.");
	});
});

it("calls the conversation as its project, also when that gets another name, and leaves a name a person gave", async () => {
	await begin(["Fine."]);
	const nameOf = (workspace: WorkspaceId, name: string) =>
		asServer(async (ctx) => {
			const { info } = await ctx.get(Workspace, { workspace });
			await until(info, (now) => now.name === name, within(`the name ${name}`, ctx));
		});
	const rename = (workspace: WorkspaceId, name: string) =>
		asOwner(async (ctx) => {
			await withTicks(await ctx.get(Workspace, { workspace }), "rename")?.setName({ name }, ctx);
		});
	await nameOf(conversation, "Shop");
	await rename(project, "Bakery");
	await nameOf(conversation, "Bakery");
	// One from before it had its project's name, and one given that by hand: both go along.
	await rename(conversation, "Conversation");
	await run((held, ctx) => held.talk({}, ctx));
	await nameOf(conversation, "Bakery");
	await rename(conversation, "Corner shop");
	await rename(project, "Corner shop");
	await run((held, ctx) => held.talk({}, ctx));
	await rename(project, "Kiosk");
	await nameOf(conversation, "Kiosk");
	// A person's own stays.
	await rename(conversation, "Where I plan");
	await rename(project, "Shop");
	await run((held, ctx) => held.talk({}, ctx));
	await nameOf(conversation, "Where I plan");
});

it("has a conversation's name that the titles leave alone", () => {
	// They name a session anew while it is called as its first message is, or as they called it before.
	assert.equal(isDue("Shop", "A cart people like", null), false);
});
