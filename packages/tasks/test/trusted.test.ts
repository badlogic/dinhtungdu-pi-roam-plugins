// The project's conversation as the one that keeps the project's sessions in order: what it may do there, what it is
// refused, and what goes to the Archive by itself. On a real server, in a real repository. Every agent is a model that
// makes the calls a test hands it, by its real tools, and writes down what came of them.
process.env.TASKS_GATHER_MS = "3000";

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PersonId,
	type PiRoamPrincipal,
	type Reference,
	sessionOf,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, People, Things } from "@earendil-works/pi-roam/v1/server";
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
import { type TasksId, TasksKind } from "../contract.ts";
import { Crew } from "../crew.ts";
import { tasksPlugin } from "../plugin.ts";
import { QUIET } from "../rules.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

let t!: TestServer;
let owner!: PagePerson;
let top: string;
let shop: string;
let project: WorkspaceId;
let list: TasksId;
let conversation: WorkspaceId;
type Server = Ctx<PiRoamPrincipal>;
const asServer = <T>(fn: (ctx: Server) => Promise<T>): Promise<T> => t.host.root(fn, context);
const asOwner = async <T>(fn: (ctx: Server) => Promise<T>): Promise<T> =>
	(await t.client(owner, context)).root(fn, context);
const git = async (cwd: string, ...args: string[]) =>
	(await promisify(execFile)("git", ["-C", cwd, ...args])).stdout.trim();

/**
 * What an agent does at each turn: the calls in the file, one after another, their answers or refusals in another. Every
 * session's agent runs this, so it looks whose turn it is by the name: the conversation, told of a piece at the same
 * moment, would else make the calls meant for another, and rightly be let.
 */
const step = () =>
	callAnswer("codemode", {
		code: `
			const { id, calls, name: whose } = JSON.parse((await tools.bash({ command: "cat ${top}/calls.json" })).output);
			if (id === "" || (await tools.pi__sessions__session__config({})).name !== whose) return;
			const came = [];
			for (const [name, args] of calls)
				try { came.push({ ok: await tools["tung__tasks__list__" + name](args) }); }
				catch (error) { came.push({ no: String(error) }); }
			await tools.write({ path: "${top}/" + id + ".json", content: JSON.stringify(came) });`,
	});
// biome-ignore lint/suspicious/noExplicitAny: whatever a tool answered, read back from JSON.
type Any = any;
type Came = { readonly ok?: Any; readonly no?: string };

const say = (session: WorkspaceId, text: string) =>
	asServer(async (ctx) =>
		(await ctx.get(SessionControl, { session: sessionOf(session) })).send(
			{ text, author: { kind: "plugin", plugin: tasksPlugin.name, name: "Test" }, requestId: crypto.randomUUID() },
			ctx,
		),
	);
/** Has the agent of `session` make `calls`. */
const as = async (
	session: WorkspaceId,
	...calls: readonly (readonly [name: string, args: unknown])[]
): Promise<Came[]> => {
	const id = crypto.randomUUID();
	await writeFile(join(top, "calls.json"), JSON.stringify({ id, calls, name: await nameOf(session) }));
	await say(session, "Do it.");
	const file = join(top, `${id}.json`);
	for (let tries = 0; tries < 300 && !existsSync(file); tries++) await pause(100);
	await writeFile(join(top, "calls.json"), JSON.stringify({ id: "", calls: [] }));
	await idle(session);
	const came: Came[] = JSON.parse(await readFile(file, "utf8"));
	if (process.env.TRACE !== undefined) console.log(JSON.stringify(calls), "=>", JSON.stringify(came));
	return came;
};
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const attentionOf = (session: WorkspaceId) =>
	asServer(async (ctx) => {
		const activity = await (await ctx.get(Workspace, { workspace: session })).activity!.watch(ctx);
		const { attention } = activity.value;
		await activity.stop();
		return attention;
	});
const idle = async (session: WorkspaceId) => {
	for (let tries = 0; tries < 200; tries++) {
		if ((await attentionOf(session)) !== "working") return;
		await pause(100);
	}
	throw new Error("it never came to rest");
};
const isArchived = (session: WorkspaceId) =>
	asServer(async (ctx) => {
		const [one] = await (await ctx.get(Things, {})).archivedOf({ workspaces: [session] }, ctx);
		return one?.archived;
	});
const nameOf = (session: WorkspaceId) =>
	asServer(async (ctx) => (await ctx.get(Workspace, { workspace: session })).info.value.name);
const made = (name: string, model?: unknown, parent = project) =>
	asServer(async (ctx) => {
		const { workspace } = await makeWorkspace(
			await ctx.get(Things, {}),
			SessionWorkspace,
			{
				workspace: parent,
				name,
				input: (model === undefined ? {} : { model }) as never,
				by: { kind: "person", person: owner.person },
			},
			ctx,
		);
		return workspace;
	});
const makeProject = (name: string, folder: string, model: unknown) =>
	asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;
		const { workspace } = await makeWorkspace(
			things,
			Project,
			{ workspace: await things.pi({}, ctx), name, input: { folder, model } as never, by },
			ctx,
		);
		return workspace;
	});
const heldAs = (ctx: Server) => ctx.get(TasksKind.contract, { workspace: project, thing: list });
const crew = <T>(does: (crew: Reference<typeof Crew>, ctx: Server) => Promise<T>) =>
	asServer(async (ctx) => does(await ctx.get(Crew, { list }), ctx));
const tasks = () => asOwner(async (ctx) => (await heldAs(ctx)).tasks!.value);
/** The session of a piece that has said nothing of how it went, and waits on the person for it. */
const begun = async (): Promise<WorkspaceId> => {
	await crew((held, ctx) =>
		held.split({ workspace: project, pieces: [{ title: "One", brief: "b" }], ask: false }, ctx),
	);
	return eventually(async () => {
		const [task] = await tasks();
		return task?.state === "needs" && task.session !== null ? task.session : undefined;
	});
};
/** The lines the conversation shows of what was done, once there are `count`. */
const lines = (count: number) =>
	asOwner(async (ctx) => {
		const held = await ctx.get(AgentConversation, { session: sessionOf(conversation), conversation: ROOT_MAIN });
		const linesOf = (view: unknown) =>
			((view as { entries?: readonly { kind: string; data: Any }[] } | null)?.entries ?? [])
				.filter(({ kind }) => kind === "tung.tasks.did")
				.map(({ data }) => data);
		const view = await until(held.view!, (now) => linesOf(now).length >= count, within(`${count} lines`, ctx));
		return linesOf(view);
	});
const providerOf = (name: string, script: Parameters<typeof testModelProvider>[1]["script"]) =>
	asServer(async (ctx) => {
		const pi = await (await ctx.get(Things, {})).pi({}, ctx);
		const provider = await testModelProvider(t, { workspace: pi, by: owner, name, script }, context);
		return { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	});

beforeEach(async () => {
	top = await realpath(await mkdtemp(join(tmpdir(), "tasks-trusted-")));
	shop = join(top, "shop");
	await mkdir(shop);
	await git(shop, "init", "-q", "-b", "main");
	await git(shop, "config", "user.name", "Ann");
	await git(shop, "config", "user.email", "ann@example.com");
	await writeFile(join(shop, "cart.txt"), "first\n");
	await git(shop, "add", ".");
	await git(shop, "commit", "-qm", "The shop");
	await writeFile(join(top, "calls.json"), JSON.stringify({ id: "", calls: [] }));
	t = await testServer({ plugins: [at("../"), at("../../worktrees/"), TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
	const model = await providerOf("Agents", Array.from({ length: 80 }, () => [step(), "Done."]).flat());
	project = await makeProject("Shop", shop, model);
	list = await asServer(async (ctx) => {
		const lists = await ctx.get(ThingsList, { workspace: project, kind: TasksKind.name, from: "" });
		const now = await until(lists.list, ({ rows }) => rows.length > 0, within("the project's work", ctx));
		return now.rows[0]?.thing as TasksId;
	});
	conversation = await asOwner(async (ctx) => withTicks(await heldAs(ctx), "run")!.talk({}, ctx));
});
afterEach(async () => {
	await t?.close(context);
	await rm(top, { recursive: true, force: true });
});

describe("a trusted conversation", () => {
	it("archives, restores, renames, reads and writes to sessions a person began, and each leaves a line", async () => {
		const mine = await made("Untitled");
		await as(mine);
		const [listed, renamed, archived] = await as(
			conversation,
			["sessions", {}],
			["rename", { session: mine, name: "Dark mode" }],
			["archive", { sessions: [mine] }],
		);
		assert.deepEqual(
			listed?.ok.map((one: Any) => [one.session, one.name, one.piece]).sort(),
			[
				[mine, "Untitled", null],
				[conversation, "Shop", null],
			].sort(),
		);
		assert.ok(renamed?.ok, renamed?.no);
		assert.deepEqual(archived?.ok, { done: [{ session: mine, name: "Dark mode" }], left: [] });
		assert.equal(await isArchived(mine), true);
		const [away, back, wrote] = await as(
			conversation,
			["sessions", { archived: true }],
			["restore", { sessions: [mine] }],
			["tell", { session: mine, text: "Go on." }],
		);
		assert.deepEqual(
			away?.ok.map((one: Any) => [one.session, one.state]),
			[[mine, "archived"]],
		);
		assert.deepEqual(back?.ok.done, [{ session: mine, name: "Dark mode" }]);
		assert.ok(wrote?.ok, wrote?.no);
		assert.equal(await isArchived(mine), false);
		assert.equal(await nameOf(mine), "Dark mode");
		const said = await lines(4);
		assert.deepEqual(
			said.map(({ did, sessions }) => [did, sessions[0].name, sessions[0].was]),
			[
				["renamed", "Dark mode", "Untitled"],
				["archived", "Dark mode", ""],
				["restored", "Dark mode", ""],
				["told", "Dark mode", ""],
			],
		);
		await idle(mine);
		const [read] = await as(conversation, ["look", { session: mine }]);
		assert.equal(read?.ok.answer, "Done.");
	});

	it("reaches nothing outside its project, and no project's conversation", async () => {
		const model = await providerOf("Others", ["Hello."]);
		const other = await makeProject("Other", top, model);
		const [theirs, loose] = [
			await made("Theirs", undefined, other),
			await made("Loose", model, await asServer(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx))),
		];
		const came = await as(
			conversation,
			["archive", { sessions: [theirs, loose, conversation, other] }],
			["rename", { session: theirs, name: "Mine now" }],
			["look", { session: loose }],
			["tell", { session: theirs, text: "Hi." }],
			["stop", { session: theirs }],
			["restore", { sessions: [theirs] }],
			["rename", { session: conversation, name: "Boss" }],
		);
		assert.deepEqual(came[0]?.ok.done, []);
		assert.deepEqual(
			came[0]?.ok.left.map(({ why }: Any) => why),
			[
				"There is no such session in this project.",
				"There is no such session in this project.",
				"It is a project's conversation.",
				"There is no such session in this project.",
			],
		);
		for (const [nth, one] of came.entries())
			if (nth !== 0 && nth !== 5)
				assert.match(one.no ?? "", /no such session|a project's conversation/, `call ${nth}`);
		assert.deepEqual(came[5]?.ok.done, []);
		assert.equal(await nameOf(theirs), "Theirs");
		assert.equal(await isArchived(theirs), false);
	});

	it("is the only one: neither a piece's session nor one a person began may do any of it", async () => {
		const [mine, victim] = [await made("Mine"), await made("Victim")];
		const piece = await begun();
		for (const session of [mine, piece]) {
			await say(conversation, "News.");
			const came = await as(
				session,
				["archive", { sessions: [victim] }],
				["rename", { session: victim, name: "x" }],
				["sessions", {}],
				["tell", { session: victim, text: "Hi." }],
			);
			assert.equal(came.length, 4);
			for (const one of came)
				assert.match(one.no ?? "", /only a project's own conversation/, `not refused: ${JSON.stringify(came)}`);
		}
		assert.equal(await isArchived(victim), false);
	});

	it("stops a session at work only when told to, then archives it", async () => {
		const busy = await made("Busy", await providerOf("Slow", [callAnswer("bash", { command: "sleep 60" }), "Late."]));
		await say(busy, "Sleep.");
		await eventually(async () => ((await attentionOf(busy)) === "working" ? true : undefined));
		const [first] = await as(conversation, ["archive", { sessions: [busy] }]);
		assert.match(first?.ok.left[0].why, /at work/);
		assert.equal(await isArchived(busy), false);
		const [second] = await as(conversation, ["archive", { sessions: [busy], stop: true }]);
		assert.equal(second?.ok.done.length, 1, JSON.stringify(second));
		assert.equal(await isArchived(busy), true);
	});

	it("never puts work away with a session: it says what is there", async () => {
		const piece = await begun();
		const [open] = await as(conversation, ["archive", { sessions: [piece] }]);
		assert.match(open?.ok.left[0].why, /piece 1, which is still open/);
		await asOwner(async (ctx) => withTicks(await heldAs(ctx), "run")!.done({ task: 1 }, ctx));
		const copy = join(
			top,
			".worktrees/shop",
			(await readdir(join(top, ".worktrees/shop"))).find((one) => !one.startsWith("."))!,
		);
		await writeFile(join(copy, "pay.txt"), "pay\n");
		const [dirty] = await as(conversation, ["archive", { sessions: [piece] }]);
		assert.match(dirty?.ok.left[0].why, /1 file not committed/);
		await git(copy, "add", ".");
		await git(copy, "commit", "-qm", "Pay");
		const [ahead] = await as(conversation, ["archive", { sessions: [piece] }]);
		assert.match(ahead?.ok.left[0].why, /1 commit not on the main branch/);
		await git(shop, "merge", "-q", await git(copy, "branch", "--show-current"));
		const [clean] = await as(conversation, ["archive", { sessions: [piece] }]);
		assert.equal(clean?.ok.done.length, 1, JSON.stringify(clean));
	});
});

describe("the trust itself", () => {
	const trust = () => asOwner(async (ctx) => (await heldAs(ctx)).trust!({}, ctx));

	it("is there with nothing pressed, is an Admin's to take away, and no agent's to take back", async () => {
		assert.deepEqual(await trust(), { on: true, works: true, why: [] });
		const mine = await made("Mine");
		await asOwner(async (ctx) => withTicks(await heldAs(ctx), "entrust")!.setTrusted({ on: false }, ctx));
		const [archived, set, all] = await as(
			conversation,
			["archive", { sessions: [mine] }],
			["set", { trusted: true, rules: "Mine now." }],
			["sessions", {}],
		);
		assert.match(archived?.no ?? "", /A person turned off/);
		assert.match(all?.no ?? "", /A person turned off/);
		assert.ok(set?.no !== undefined, "an agent's settings know no trust");
		assert.deepEqual(await trust(), { on: false, works: false, why: [] });
		assert.equal(await isArchived(mine), false);
	});

	it("rests while someone who isn't Admin of the project can write in the conversation", async () => {
		const bo = await asServer(async (ctx) =>
			(await ctx.get(People, {})).createPerson(
				{ name: "Bo", madeBy: { kind: "person", person: owner.person } as never },
				ctx,
			),
		);
		const give = (role: "participant" | "viewer" | "admin") =>
			asOwner(async (ctx) =>
				withTicks(await ctx.get(Workspace, { workspace: project }), "share")!.setRole(
					{ party: { kind: "person", person: bo as PersonId }, role },
					ctx,
				),
			);
		await give("participant");
		assert.deepEqual(await trust(), { on: true, works: false, why: ["Bo"] });
		const mine = await made("Mine");
		const [refused] = await as(conversation, ["archive", { sessions: [mine] }]);
		assert.match(refused?.no ?? "", /Bo can write in it without being Admin/);
		await give("viewer");
		assert.equal((await trust()).works, true, "one who only reads asks for nothing");
		await give("admin");
		assert.equal((await trust()).works, true);
	});
});

describe("finished work", () => {
	const tidy = (after: number) => crew((held, ctx) => held.tidy({ workspace: project, now: Date.now() + after }, ctx));
	/** A piece done by its own session, its end told to the conversation. */
	const finished = async () => {
		const piece = await begun();
		await as(piece, ["finish", { note: "There." }]);
		assert.equal((await tasks())[0]?.state, "done");
		return piece;
	};

	it("goes to the Archive a while after the conversation heard of it, says so in one line, and a word brings it back", async () => {
		const piece = await finished();
		// Not before it was told, however long ago it was done.
		assert.deepEqual(await tidy(QUIET * 3), []);
		await eventually(async () => ((await crewUnheard()) === 0 ? true : undefined));
		await idle(conversation);
		assert.deepEqual(await tidy(0), []);
		assert.equal(await isArchived(piece), false);
		assert.deepEqual(await tidy(QUIET + 1_000), [piece]);
		assert.equal(await isArchived(piece), true);
		const [said] = await lines(1);
		assert.equal(said.finished, true);
		assert.deepEqual(
			said.sessions.map(({ name }: Any) => name),
			["One"],
		);
		const before = (await answered(conversation)).length;
		await asOwner(async (ctx) =>
			withTicks(await heldAs(ctx), "run")!.answer({ task: 1, text: "One more thing." }, ctx),
		);
		assert.equal(await isArchived(piece), false);
		assert.equal((await tasks())[0]?.state, "working");
		assert.equal((await answered(conversation)).length, before, "the line woke nobody");
	});

	it("stays while something in it is not on main, and once a person took it out again", async () => {
		const piece = await finished();
		await eventually(async () => ((await crewUnheard()) === 0 ? true : undefined));
		await idle(conversation);
		const copy = join(
			top,
			".worktrees/shop",
			(await readdir(join(top, ".worktrees/shop"))).find((one) => !one.startsWith("."))!,
		);
		await writeFile(join(copy, "left.txt"), "left\n");
		await tidy(0);
		assert.deepEqual(await tidy(QUIET + 1_000), []);
		await rm(join(copy, "left.txt"));
		await tidy(0);
		assert.deepEqual(await tidy(QUIET + 1_000), [piece]);
		await asOwner(async (ctx) =>
			withTicks(await ctx.get(Workspace, { workspace: project }), "move")!.archiveWorkspace(
				{ workspace: piece, archived: false },
				ctx,
			),
		);
		assert.deepEqual(await tidy(QUIET * 5), []);
		assert.equal(await isArchived(piece), false);
	});

	it("remembers over a restart how long it was left alone, and that the trust was taken away", async () => {
		const piece = await finished();
		await eventually(async () => ((await crewUnheard()) === 0 ? true : undefined));
		await idle(conversation);
		assert.deepEqual(await tidy(0), []);
		await asOwner(async (ctx) => withTicks(await heldAs(ctx), "entrust")!.setTrusted({ on: false }, ctx));
		t = await t.restart(context);
		const now = await asOwner(async (ctx) => (await heldAs(ctx)).trust!({}, ctx));
		assert.equal(now.on, false);
		// Put away by the project itself, which needs no trust in the conversation.
		assert.deepEqual(await tidy(QUIET + 1_000), [piece]);
	});

	it("is looked after with no page open: a session is known before a person puts it away by hand", async () => {
		const mine = await made("By hand");
		t = await t.restart(context);
		await pause(5_000);
		await asOwner(async (ctx) =>
			withTicks(await ctx.get(Workspace, { workspace: project }), "move")!.archiveWorkspace(
				{ workspace: mine, archived: true },
				ctx,
			),
		);
		const [away] = await as(conversation, ["sessions", { archived: true }]);
		assert.deepEqual(
			away?.ok.map((one: Any) => one.name),
			["By hand"],
		);
	});

	it("stays where nobody wants it put away", async () => {
		await asOwner(async (ctx) => withTicks(await heldAs(ctx), "run")!.set({ archives: false }, ctx));
		await finished();
		await eventually(async () => ((await crewUnheard()) === 0 ? true : undefined));
		await tidy(0);
		assert.deepEqual(await tidy(QUIET * 2), []);
	});
});

it("gives a session it goes on with a copy of its own, and leaves what wasn't committed where it was", async () => {
	const mine = await made("Half done");
	await as(mine);
	await writeFile(join(shop, "draft.txt"), "draft\n");
	const [taken] = await as(conversation, ["take", { session: mine, text: "Finish it." }]);
	assert.deepEqual(taken?.ok.ids, [1], taken?.no);
	await idle(mine);
	const [copy] = (await readdir(join(top, ".worktrees/shop"))).filter((one) => !one.startsWith("."));
	assert.ok(copy !== undefined, "a copy of its own");
	assert.equal(await readFile(join(shop, "draft.txt"), "utf8"), "draft\n");
	assert.equal(existsSync(join(top, ".worktrees/shop", copy, "draft.txt")), false);
	const heard = await asOwner(async (ctx) => {
		const held = await ctx.get(AgentConversation, { session: sessionOf(mine), conversation: ROOT_MAIN });
		return JSON.stringify(
			await until(held.view!, (now) => JSON.stringify(now ?? "").includes("Finish it."), within("it", ctx)),
		);
	});
	assert.match(heard, /still in the folder you worked in before/);
});

const answered = (session: WorkspaceId) =>
	asServer(
		async (ctx) =>
			(await (await ctx.get(SessionControl, { session: sessionOf(session) })).answer({ entries: 60 }, ctx)).answers,
	);
/** How many ends the conversation has yet to hear of. */
const crewUnheard = () => asServer(async (ctx) => (await ctx.get(Crew, { list })).unheard({}, ctx));
const eventually = async <T>(look: () => Promise<T | undefined>): Promise<T> => {
	for (let tries = 0; tries < 200; tries++) {
		const now = await look();
		if (now !== undefined) return now;
		await pause(100);
	}
	throw new Error("it never came");
};
