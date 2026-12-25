// Automations on a real server with sessions of their own: a missed one that runs once and says it is late, one whose
// run a stop of the server cut off, a chosen session that keeps its context, and the agent's tools. No page is open in
// any of them.
import assert from "node:assert/strict";
import { appendFile, copyFile, mkdir, readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	isChordError,
	type PiRoamPrincipal,
	sessionOf,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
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
import { type AutomationId, AutomationKind, type Make, type State } from "../contract.ts";
import { automationsPlugin } from "../plugin.ts";
import { type Row, Store, type Stored } from "../store.ts";
import { faults } from "./faults.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
process.env.AUTOMATIONS_LOOK_MS = "300";

let t: TestServer;
let owner: PagePerson;
let project: WorkspaceId;
beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
});
afterEach(() => t?.close(context));

const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> => t.host.root(fn, context);
const asOwner = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
	(await t.client(owner, context)).root(fn, context);
const byOwner = () => ({ kind: "person", person: owner.person }) as const;

const begin = (script: Parameters<typeof testModelProvider>[1]["script"]) =>
	asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const provider = await testModelProvider(t, { workspace: pi, by: owner, script }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		({ workspace: project } = await makeWorkspace(
			things,
			Project,
			{ workspace: pi, name: "Shop", input: { folder: "/tmp", model }, by: byOwner() },
			ctx,
		));
	});
const DAILY: Make = { prompt: "Look at the errors.", when: { kind: "daily", time: "09:00" }, zone: "Europe/Berlin" };
const automation = (workspace: WorkspaceId, input: Make = DAILY) =>
	asServer(
		async (ctx) =>
			(
				await makeThing(
					await ctx.get(Things, {}),
					AutomationKind,
					{ workspace, name: "Errors", input, by: byOwner() },
					ctx,
				)
			).thing,
	);
const session = (name: string) =>
	asServer(
		async (ctx) =>
			(
				await makeWorkspace(
					await ctx.get(Things, {}),
					SessionWorkspace,
					{ workspace: project, name, input: {}, by: byOwner() },
					ctx,
				)
			).workspace,
	);
const rowOf = (thing: AutomationId) =>
	asServer(async (ctx) => (await (await ctx.get(Store, {})).rows.one.page({ thing }, 1, ctx)).items[0]);
/** Writes `now` over what is stored, as if time had gone by while nobody looked. */
const store = async (thing: AutomationId, now: Partial<Stored>) => {
	const row = (await rowOf(thing)) as Row;
	await asServer(async (ctx) => {
		await (await ctx.get(Store, {})).put({ ...row, now: { ...row.now, ...now } }, ctx);
	});
};
const stateWhen = (workspace: WorkspaceId, thing: AutomationId, what: string, is: (state: State) => boolean) =>
	asOwner(async (ctx) => {
		const held = await ctx.get(AutomationKind.contract, { workspace, thing });
		return until(held.now!, is, within(what, ctx));
	});
const held = (workspace: WorkspaceId, thing: AutomationId, ctx: Ctx<PiRoamPrincipal>) =>
	ctx.get(AutomationKind.contract, { workspace, thing }).then((one) => withTicks(one, "steer"));
type Steer = NonNullable<Awaited<ReturnType<typeof held>>>;
const steer = (
	workspace: WorkspaceId,
	thing: AutomationId,
	act: (one: Steer, ctx: Ctx<PiRoamPrincipal>) => Promise<unknown>,
) =>
	asOwner(async (ctx) => {
		const one = await held(workspace, thing, ctx);
		assert.ok(one !== undefined);
		await act(one, ctx);
	});
const sessions = () =>
	asServer(async (ctx) => {
		const children = await (await ctx.get(Workspace, { workspace: project })).children.watch(ctx);
		const { rows } = children.value;
		await children.stop();
		return rows.filter(({ kind }) => kind === SessionWorkspace.name);
	});
const answersIn = (workspace: WorkspaceId) =>
	asServer(async (ctx) =>
		(await ctx.get(SessionControl, { session: sessionOf(workspace) })).answer({ entries: 100 }, ctx),
	);
const HOUR = 3_600_000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("over a restart of the server", () => {
	it("keeps its time, and runs what it missed meanwhile once, saying it is late", async () => {
		await begin(["Two new errors."]);
		const thing = await automation(project);
		const { due } = (await rowOf(thing))!.now;
		assert.ok(due !== null && due > Date.now());
		t = await t.restart(context);
		assert.equal((await rowOf(thing))?.now.due, due, "the same time as before");
		// Pi was off since three days before it was due.
		await store(thing, { due: Date.now() - 72 * HOUR });
		t = await t.restart(context);
		const { last, count, due: next } = await stateWhen(project, thing, "the late run", (now) => now.last !== null);
		assert.equal(last?.how, "done", last?.why);
		assert.equal(last?.late, true);
		assert.ok(next !== null && next > Date.now());
		await wait(1_500);
		assert.equal(count, 1);
		assert.equal((await rowOf(thing))?.now.count, 1, "once for the three days");
		const made = await sessions();
		assert.deepEqual(
			made.map(({ workspace }) => workspace),
			[last?.session],
		);
		assert.match(made[0]?.name ?? "", /^Errors, \d{4}-\d\d-\d\d \d\d:\d\d$/);
		assert.equal((await answersIn(last?.session as WorkspaceId)).answers.length, 1);
	});

	it("goes on with a run that was cut off, with one session and one message", async () => {
		await begin(["Looked."]);
		const thing = await automation(project);
		// Taken, its session made, and not known yet: the server stopped between the two.
		const at = Date.now();
		await steer(project, thing, (held, ctx) => held.run({}, ctx));
		const { last } = await stateWhen(project, thing, "the first run", (now) => now.last !== null);
		const { now } = (await rowOf(thing))!;
		const run = {
			id: `${thing}:cut`,
			at: now.last?.at ?? at,
			due: null,
			late: false,
			session: null,
			sent: null,
			nothing: null,
		};
		await store(thing, { running: run, last: null });
		t = await t.restart(context);
		const again = await stateWhen(project, thing, "the run cut off", (one) => one.last !== null);
		assert.equal(again.last?.session, last?.session, "the session it had made");
		assert.equal((await sessions()).length, 1);
		// And one whose message had gone out: sent again under the same id, it is heard once.
		const before = (await answersIn(last?.session as WorkspaceId)).answers.length;
		await store(thing, { running: { ...run, session: last?.session ?? null }, last: null });
		await stateWhen(project, thing, "the same run", (one) => one.last !== null);
		assert.equal((await answersIn(last?.session as WorkspaceId)).answers.length, before);
	});
});

it("goes on over a reload of the plugin, once and in one session", async () => {
	await t.close(context);
	// A copy to change: beside the plugin, so its imports are found.
	const copy = join(ROOT, `test/copy-${process.pid}`);
	await mkdir(copy);
	try {
		for (const file of await readdir(ROOT))
			if (/\.(tsx?|css|json|md)$/.test(file)) await copyFile(join(ROOT, file), join(copy, file));
		t = await testServer({ plugins: [copy, TEST_MODEL_PROVIDER] }, context);
		owner = await machineOwner(t, context);
		await begin([callAnswer("bash", { command: "sleep 3" }), "Looked."]);
		const thing = await automation(project);
		await steer(project, thing, (one, ctx) => one.run({}, ctx));
		// While the run is on its way to its session, and once more while that works.
		for (const word of ["One", "Two"]) {
			await appendFile(join(copy, "keeper.ts"), `\n// ${word}.\n`);
			await t.apply(context);
		}
		const { last, count } = await stateWhen(project, thing, "the run", (now) => now.last !== null);
		assert.equal(last?.how, "done", last?.why);
		assert.equal(count, 1);
		assert.equal((await sessions()).length, 1);
		assert.equal((await answersIn(last?.session as WorkspaceId)).answers.length, 1);
		assert.deepEqual(faults(t.errors), []);
	} finally {
		await rm(copy, { recursive: true, force: true });
	}
});

describe("a run", () => {
	it("goes to the session chosen each time, one after the other", async () => {
		await begin([callAnswer("bash", { command: "sleep 2" }), "First.", "Second."]);
		const chosen = await session("Watch");
		const thing = await automation(chosen);
		await steer(chosen, thing, (held, ctx) => held.run({}, ctx));
		await stateWhen(chosen, thing, "its session", (now) => now.running?.session === chosen);
		await assert.rejects(
			steer(chosen, thing, (held, ctx) => held.run({}, ctx)),
			(error) => isChordError(error, "invalid"),
		);
		// Its time comes while it runs: that waits for the end.
		const { now } = (await rowOf(thing))!;
		await store(thing, { due: Date.now() - 1_000, running: now.running });
		await stateWhen(chosen, thing, "the second run", (state) => state.last !== null && state.count === 2);
		const done = await stateWhen(chosen, thing, "both over", (state) => state.count === 2 && state.running === null);
		assert.equal(done.last?.how, "done");
		assert.deepEqual(
			(await answersIn(chosen)).answers.map(({ text }) => text),
			["First.", "Second."],
		);
		assert.equal((await sessions()).length, 1, "no other session");
	});

	it("waits while its session is archived, and runs once that is back", async () => {
		await begin(["Here."]);
		const chosen = await session("Watch");
		const thing = await automation(chosen);
		const archive = (archived: boolean) =>
			asOwner(async (ctx) => {
				const move = withTicks(await ctx.get(Workspace, { workspace: project }), "move");
				await move?.archiveWorkspace({ workspace: chosen, archived }, ctx);
			});
		await archive(true);
		await store(thing, { due: Date.now() - HOUR });
		await wait(1_500);
		assert.equal((await rowOf(thing))?.now.count, 0);
		await archive(false);
		const { last } = await stateWhen(chosen, thing, "the run", (now) => now.last !== null);
		assert.equal(last?.late, true);
	});

	it("says what went wrong, and is gone with its automation", async () => {
		await asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			({ workspace: project } = await makeWorkspace(
				things,
				Project,
				{ workspace: pi, name: "Bare", input: { folder: "/tmp" }, by: byOwner() },
				ctx,
			));
		});
		const thing = await automation(project);
		await steer(project, thing, (held, ctx) => held.run({}, ctx));
		const { last } = await stateWhen(project, thing, "the failure", (now) => now.last !== null);
		assert.equal(last?.how, "failed");
		assert.match(last?.why ?? "", /no model/);
		await asOwner(async (ctx) => {
			const move = withTicks(await ctx.get(Workspace, { workspace: project }), "move");
			await move?.removeThing({ thing }, ctx);
		});
		while ((await rowOf(thing)) !== undefined) await wait(50);
	});
});

/** What the agent's script wrote down. */
type One = {
	readonly automation: AutomationId;
	readonly name: string;
	readonly next: string | null;
	readonly state: State;
};
type Told = {
	readonly failed?: string;
	readonly mine: One;
	readonly fresh: One;
	readonly refused: string;
	readonly changed: One;
	readonly paused: One;
	readonly automations: readonly One[];
	readonly left: readonly string[];
};

it("is made, listed, changed, paused and deleted by an agent", async () => {
	await begin([
		callAnswer("codemode", {
			code: `
				const say = (said) => tools.write({ path: "/tmp/automations-${process.pid}.json", content: JSON.stringify(said) });
				try {
				const T = "tung__automations__automation__";
				const when = { kind: "weekly", days: [1, 3], time: "09:00" };
				const mine = await tools[T + "make"]({ name: "Mine", prompt: "Look.", when, zone: "Europe/Berlin" });
				const fresh = await tools[T + "make"]({ name: "Fresh", prompt: "Look.", when, fresh: true, limit: 3, quiet: true });
				let refused = "";
				try { await tools[T + "make"]({ name: "Past", prompt: "Look.", when: { kind: "once", date: "2020-01-01", time: "09:00" } }); }
				catch (error) { refused = String(error); }
				const changed = await tools[T + "change"]({ automation: mine.automation, change: { quiet: true, when: { kind: "every", minutes: 30 } } });
				const paused = await tools[T + "pause"]({ automation: mine.automation });
				const { automations } = await tools[T + "list"]({});
				await tools[T + "delete"]({ automation: mine.automation });
				await tools[T + "run"]({ automation: fresh.automation });
				await tools[T + "resume"]({ automation: fresh.automation });
				const left = (await tools[T + "list"]({})).automations.map(({ name }) => name);
				await say({ mine, fresh, refused, changed, paused, automations, left });
				} catch (error) { await say({ failed: String(error) }); }`,
		}),
		"Made.",
	]);
	const chosen = await session("Talk");
	await asServer(async (ctx) => {
		await (await ctx.get(SessionControl, { session: sessionOf(chosen) })).send(
			{ text: "Go.", author: { kind: "plugin", plugin: automationsPlugin.name, name: "Test" }, requestId: "go" },
			ctx,
		);
	});
	const path = `/tmp/automations-${process.pid}.json`;
	let said: Told | undefined;
	while (said === undefined) {
		await wait(100);
		said = await readFile(path, "utf8").then(JSON.parse, () => undefined);
		const { state, answers } = await answersIn(chosen);
		if (said === undefined && state === "idle" && answers.length > 0) throw new Error("the script failed");
	}
	await rm(path);
	assert.equal(said.failed, undefined);
	assert.match(said.mine.next ?? "", /^\d{4}-\d\d-\d\d 09:00 Europe\/Berlin$/);
	assert.equal(said.fresh.state.limit, 3);
	assert.deepEqual(
		[said.mine, said.fresh, said.changed].map(({ state }) => state.quiet),
		[false, true, true],
	);
	assert.match(said.refused, /passed/);
	assert.ok((said.changed.state.due ?? 0) <= Date.now() + 30 * 60_000);
	assert.equal(said.paused.next, null);
	assert.deepEqual(said.automations.map(({ name }) => name).sort(), ["Fresh", "Mine"]);
	assert.deepEqual(said.left, ["Fresh"]);
	// The one beside its session runs in the project, in a session of its own.
	const { last } = await stateWhen(project, said.fresh.automation, "its run", (now) => now.last !== null);
	assert.ok(last?.session !== null && last?.session !== chosen);
	assert.equal((await sessions()).length, 2);
});
