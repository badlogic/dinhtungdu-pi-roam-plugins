// Driving on a real server: a session's agent uses its project's app with no page open, what it leaves running ends with
// its turn, and nothing is left when it is stopped, when its worker is gone, or when Pi stops. Then what other plugins
// may ask. Skipped like the runs by hand.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
	type SessionId,
	type Static,
} from "@earendil-works/pi-roam/v1";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { Drive } from "../contract.server.ts";
import type { Run as KeptRun, Plan, Started, Step, Went } from "../contract.ts";
import { processes } from "../hands/processes.ts";
import type * as shapes from "../hands/shapes.ts";
import { drivePlugin } from "../plugin.ts";
import { pause, planned, SKIP } from "./by-hand.ts";
import { FILES, project } from "./projects.ts";
import { at, sessionIn } from "./sessions.ts";

// What the program on the machine reads and answers is what the contract says, both ways.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
export const SAME: [
	Same<Plan, shapes.Plan>,
	Same<Step, shapes.Step>,
	Same<Went, shapes.Went>,
	Same<KeptRun, shapes.Run>,
] = [true, true, true, true];

const WEB = planned("web", { run: ["npm run dev"], shows: "Allotment" });
const script = (code: string) => callAnswer("codemode", { code });
/** What an agent's script saw, left in its project for the test to read. */
const tell = (value: string) => `await tools.write({ path: "seen.json", content: JSON.stringify(${value}) });`;

describe("driving in a session", { skip: SKIP }, () => {
	let t: TestServer;
	let owner: PagePerson;
	const open: Awaited<ReturnType<typeof project>>[] = [];
	beforeEach(async () => {
		t = await testServer({ plugins: [at("../"), TEST_MODEL_PROVIDER] }, context);
		owner = await machineOwner(t, context);
	});
	afterEach(async () => {
		await t?.close(context);
		for (const one of open.splice(0)) await one.gone();
		// With Pi gone what it began clears itself away, which takes a moment.
		for (let looks = 0; looks < 40 && (await left()).length > 0; looks++) await pause(250);
		assert.deepEqual(await left(), [], "nothing is left on this machine");
	});
	const made = async (files: Readonly<Record<string, string>>) => {
		const one = await project(files);
		open.push(one);
		return one;
	};
	/** Processes that work for any run of this server: its folder is in the command of each, or its run's is. */
	const left = async () =>
		(await processes())
			.filter(({ args }) => args.includes(`${t.home}/`) && args.includes("/drive/"))
			.map(({ args }) => args);

	const drive = <T>(does: (drive: Reference<typeof Drive>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
		t.host.root(async (ctx) => does(await ctx.get(Drive, {}), ctx), context);
	const say = (session: SessionId, text: string) =>
		t.host.root(
			async (ctx) =>
				(await ctx.get(SessionControl, { session })).send(
					{
						text,
						author: { kind: "plugin", plugin: drivePlugin.name, name: "Test" },
						requestId: crypto.randomUUID(),
					},
					ctx,
				),
			context,
		);
	const record = (session: SessionId) => drive((one, ctx) => one.record({ session, run: "" }, ctx));
	const when = async (session: SessionId, holds: (run: KeptRun | null) => boolean): Promise<KeptRun> => {
		for (let looks = 0; looks < 400; looks++) {
			const run = await record(session);
			if (holds(run) && run !== null) return run;
			await pause(100);
		}
		throw new Error(`the run never got there: ${JSON.stringify(await record(session)).slice(0, 600)}`);
	};
	const seen = async <T>(root: string): Promise<T> => {
		for (let looks = 0; looks < 400; looks++) {
			const text = await readFile(join(root, "seen.json"), "utf8").catch(() => "");
			if (text !== "") return JSON.parse(text) as T;
			await pause(100);
		}
		throw new Error("the agent wrote nothing");
	};

	it("lets an agent find, start, use and stop its app, and remembers what worked", async () => {
		const p = await made(FILES.web);
		const session = await sessionIn(t, owner, p.root, "Beds", [
			script(`
				const app = tools.tung__drive__app;
				const found = await app.find({});
				const started = await app.start({ size: "phone" });
				const used = await app.use({ steps: [{ type: "North side", into: "Bed" }, { press: "Plant it" }, { wait: "Beans in North side" }] });
				const run = await app.stop({ brief: true });
				const again = await app.find({});
				${tell("{ found, started, used, run, again }")}
				return "done";`),
			"It works.",
		]);
		await say(session, "Try it");
		const told = await seen<{
			found: { worked: null; plans: { plan: Plan; because: string }[]; first: string[] };
			started: Static<typeof Started>;
			used: { kind: string; steps: Went[] };
			run: KeptRun;
			again: { worked: { plan: Plan } };
		}>(p.root);
		assert.equal(told.found.worked, null);
		assert.deepEqual(told.found.plans[0], {
			plan: planned("web", { run: ["npm run dev"] }),
			because: 'package.json: "dev": node server.js',
		});
		assert.equal(told.started.kind, "ready");
		assert.deepEqual(
			told.used.steps.map(({ ok }) => ok),
			[true, true, true],
		);
		assert.equal(told.run.over?.left, 0);
		assert.equal(told.run.steps.length, 0);
		assert.deepEqual(told.again.worked.plan, planned("web", { run: ["npm run dev"] }));
		const kept = await record(session);
		assert.equal(kept?.steps.length, 4);
		assert.ok((await readFile(kept?.steps[2]?.picture ?? "")).length > 5_000);
		assert.deepEqual(t.errors, []);
	});

	it("ends an app with the turn that began it, and with a stop in the middle of a step", async () => {
		const p = await made(FILES.web);
		const session = await sessionIn(t, owner, p.root, "Beds", [
			script(`return (await tools.tung__drive__app__start({ plan: ${JSON.stringify(WEB)} })).kind;`),
			"I forgot to stop it.",
			script(`
				await tools.tung__drive__app__start({ plan: ${JSON.stringify(WEB)} });
				return await tools.tung__drive__app__use({ steps: [{ wait: "never comes", seconds: 100 }] });`),
			"Stopped.",
		]);
		await say(session, "Try it");
		const first = await when(session, (run) => run?.over !== null && run?.over !== undefined);
		assert.deepEqual([first.over?.why, first.over?.left], ["stopped", 0]);
		await say(session, "Again");
		await when(session, (run) => run !== null && run.run !== first.run && run.doctor !== null);
		await pause(1_500);
		await t.host.root(
			async (ctx) => void (await (await ctx.get(SessionControl, { session })).stop({}, ctx)),
			context,
		);
		const second = await when(
			session,
			(run) => run?.run !== first.run && run?.over !== null && run?.over !== undefined,
		);
		assert.equal(second.over?.left, 0);
	});

	it("ends an app whose session's worker is killed", async () => {
		const p = await made(FILES.web);
		const session = await sessionIn(t, owner, p.root, "Beds", [
			script(`
				await tools.tung__drive__app__start({ plan: ${JSON.stringify(WEB)} });
				return await tools.tung__drive__app__use({ steps: [{ wait: "never comes", seconds: 100 }] });`),
			"It was interrupted.",
		]);
		await say(session, "Try it");
		await when(session, (run) => run?.doctor !== null && run !== null);
		const workers = (await processes()).filter(
			({ parent, args }) => parent === process.pid && /worker\.js/.test(args),
		);
		assert.ok(workers.length > 0);
		for (const { pid } of workers) process.kill(pid, "SIGKILL");
		const run = await when(session, (now) => now?.over !== null && now?.over !== undefined);
		assert.equal(run.over?.left, 0);
	});

	it("is there for other plugins, one app at a time on a machine", async () => {
		const [p, q] = [await made(FILES.service), await made(FILES.library)];
		const session = await sessionIn(t, owner, p.root, "Tides", ["Hello."]);
		const other = await sessionIn(t, owner, q.root, "Slugs", ["Hello."]);
		const begin = { plan: planned("service", { run: ["npm start"], open: "/health" }) };
		const started = await drive((one, ctx) => one.start({ session, begin }, ctx));
		assert.equal(started.kind, "ready", JSON.stringify(started));
		const second = await drive((one, ctx) => one.start({ session: other, begin: {} }, ctx));
		assert.equal(second.kind, "busy");
		// Whoever began it is gone since; it goes on until it is stopped.
		const used = await drive((one, ctx) => one.use({ session, steps: [{ request: "/tides" }] }, ctx));
		assert.equal(used.kind === "used" && used.steps[0]?.answer, "200\n[]");
		assert.equal((await drive((one, ctx) => one.stop({ session }, ctx)))?.over?.left, 0);
		const none = await drive((one, ctx) => one.use({ session, steps: [{ request: "/tides" }] }, ctx));
		assert.equal(none.kind, "none");
		const third = await drive((one, ctx) => one.start({ session: other, begin: {} }, ctx));
		assert.equal(third.kind, "ready", JSON.stringify(third));
		// Pi stops with an app running: `afterEach` finds nothing of it.
	});

	it("clears away what a crash left, once Pi is there again", async () => {
		const p = await made(FILES.web);
		const session = await sessionIn(t, owner, p.root, "Beds", ["Hello."]);
		assert.equal((await drive((one, ctx) => one.start({ session, begin: { plan: WEB } }, ctx))).kind, "ready");
		const run = await record(session);
		const kept = join(run?.steps[0]?.picture ?? "", "../..");
		const alive = JSON.parse(await readFile(join(kept, "alive.json"), "utf8")) as {
			holder: { pid: number };
			known: { pid: number; since: string }[];
			work: string;
		};
		const front = (await processes()).find(({ args }) => args.includes(`front ${kept}`));
		for (const pid of [front?.pid, alive.holder.pid]) process.kill(pid as number, "SIGKILL");
		t = await t.restart(context);
		const after = await when(session, (now) => now?.over !== null && now?.over !== undefined);
		assert.deepEqual([after.over?.why, after.over?.left], ["lost", 0]);
		const were = new Map(alive.known.map(({ pid, since }) => [pid, since]));
		assert.deepEqual(
			(await processes()).filter(({ pid, since, args }) => were.get(pid) === since || args.includes(alive.work)),
			[],
		);
	});
});
