// The checks on a real server with a real session, and no page open: a goal that fixes a failing check by itself, goals
// that end, a pass that goes out of date, an agent's proposal, and what other plugins may ask.

import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
	type SessionId,
	sessionOf,
	until,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	type testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { type SessionAction as TheirAction, SessionActions as TheirActions } from "../../replies/contract.server.ts";
import { type PillAction as TheirPill, offered as theirs } from "../../replies/contract.web.ts";
import { Checks } from "../contract.server.ts";
import { type Goal, type Now, SessionChecks } from "../contract.ts";
import { projectOf } from "../keeper.ts";
import { type SessionAction, SessionActions } from "../pills.server.ts";
import { offered, type PillAction } from "../pills.web.ts";
import { checksPlugin } from "../plugin.ts";
import { ChecksStore } from "../store.ts";
import { at, pause, sessionIn, shop } from "./shop.ts";

type Script = Parameters<typeof testModelProvider>[1]["script"];
const TESTS = ["npm test"];
const fix = (n: number) => callAnswer("bash", { command: `echo ${n} > total.txt` });

let t: TestServer;
let owner: PagePerson;
let folder: Awaited<ReturnType<typeof shop>>;
let session: SessionId;
beforeEach(async () => {
	folder = await shop();
	t = await testServer({ plugins: [at("../"), TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
});
afterEach(async () => {
	await t?.close(context);
	await folder.gone();
});

const begin = async (script: Script, commands: string[] = TESTS) => {
	session = await sessionIn(t, owner, folder.root, script);
	if (commands.length > 0) await asOwner((checks, ctx) => checks.use({ commands }, ctx));
};
/** Asks as the person, and is gone with the answer: no page stays open. */
const asOwner = async <T>(
	does: (checks: Reference<typeof SessionChecks>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
): Promise<T> =>
	(await t.client(owner, context)).root(async (ctx) => does(await ctx.get(SessionChecks, { session }), ctx), context);
const now = (holds: (now: Now) => boolean, what: string) =>
	asOwner((checks, ctx) => until(checks.now, holds, within(what, ctx)));
const asPlugin = <T>(does: (checks: Reference<typeof Checks>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
	t.host.root(async (ctx) => does(await ctx.get(Checks, {}), ctx), context);
const standing = async () => (await asPlugin((checks, ctx) => checks.standing({ session }, ctx))).standing;
/** The goal once it is over, read from what is stored: nothing of this holds the session's checks. */
const over = async (): Promise<Goal> => {
	for (let tries = 0; tries < 300; tries++) {
		const goal = await t.host.root(
			async (ctx) => (await (await ctx.get(ChecksStore, {})).sessions.one.page({ session }, 1, ctx)).items[0]?.goal,
			context,
		);
		if (goal && goal.over !== "") return goal;
		await pause(100);
	}
	throw new Error("the goal never ended");
};
const aim = (rounds = 5) => asOwner((checks, ctx) => checks.aim({ text: "The total is 3.", rounds }, ctx));
const answers = async () =>
	t.host.root(
		async (ctx) => (await (await ctx.get(SessionControl, { session })).answer({ entries: 60 }, ctx)).answers,
		context,
	);
const say = (text: string) =>
	t.host.root(
		async (ctx) =>
			(await ctx.get(SessionControl, { session })).send(
				{
					text,
					author: { kind: "plugin", plugin: checksPlugin.name, name: "Test" },
					requestId: crypto.randomUUID(),
				},
				ctx,
			),
		context,
	);

describe("a result", () => {
	it("passes for the files as they are, goes out of date with an edit, and counts again once that is undone", async () => {
		await begin([], ["npm run check", "npm test"]);
		assert.equal(await standing(), "unknown");
		assert.equal((await asPlugin((checks, ctx) => checks.run({ session }, ctx))).state, "failed");
		assert.equal(await standing(), "failed");
		await folder.write("3\n");
		assert.equal(await standing(), "stale");
		const ran = await asPlugin((checks, ctx) => checks.run({ session }, ctx));
		assert.deepEqual([ran.state, ran.results.map(({ exit }) => exit)], ["passed", [0, 0]]);
		// Someone looks on: the mark follows the files without being asked.
		await asOwner(async (checks, ctx) => {
			await until(checks.now, (seen) => seen.standing === "passed", within("the pass", ctx));
			await folder.write("4\n");
			await until(checks.now, (seen) => seen.standing === "stale", within("out of date", ctx));
			await folder.write("3\n");
			await until(checks.now, (seen) => seen.standing === "passed", within("the pass again", ctx));
			await folder.git("commit", "-qam", "Fix the total");
		});
		assert.equal(await standing(), "passed", "the same files, committed");
		assert.equal(await folder.git("status", "--porcelain"), "");
		await asOwner((checks, ctx) => checks.use({ commands: TESTS }, ctx));
		assert.equal(await standing(), "stale", "other commands");
	});

	it("is of no state when the files change under it, and says so", async () => {
		await begin([], ["date +%N%s >> log.txt; echo $RANDOM >> log.txt"]);
		assert.equal((await asPlugin((checks, ctx) => checks.run({ session }, ctx))).state, "stale");
		const seen = await now(({ at, looked }) => looked && at > 0, "the run");
		assert.deepEqual([seen.standing, seen.moved], ["stale", true]);
	});

	it("runs to its end though whoever asked is gone, and stops when told to", async () => {
		await begin([], ["sleep 1; echo done"]);
		void asOwner(async (checks, ctx) => {
			void checks.run({}, ctx).catch(() => {});
			await until(checks.now, (seen) => seen.standing === "running", within("the run", ctx));
		});
		await pause(700);
		assert.equal(await standing(), "running");
		await pause(1_500);
		assert.equal(await standing(), "passed");
		await asOwner((checks, ctx) => checks.use({ commands: ["sleep 30"] }, ctx));
		const run = asPlugin((checks, ctx) => checks.run({ session }, ctx));
		await now((seen) => seen.standing === "running", "the run");
		await asOwner((checks, ctx) => checks.stop({}, ctx));
		assert.equal((await run).state, "stopped");
	});
});

describe("a goal", () => {
	it("has the agent fix a failing check by itself", async () => {
		await begin(["The total is 3 now.", fix(3), "Now it is.", "Nothing more."]);
		await aim();
		const goal = await over();
		assert.deepEqual([goal.over, goal.round], ["reached", 2]);
		assert.equal(await standing(), "passed");
		const said = await answers();
		assert.deepEqual(
			said.map(({ text, author }) => [text, author?.kind]),
			[
				["The total is 3 now.", "person"],
				["Now it is.", "plugin"],
			],
		);
	});

	it("ends after as many tries as it was given", async () => {
		const wrong = (n: number) => [fix(n), `It is ${n}.`];
		await begin([...wrong(5), ...wrong(6), ...wrong(7), ...wrong(8)]);
		await aim(3);
		const goal = await over();
		assert.deepEqual([goal.over, goal.round, goal.failures.length], ["rounds", 3, 3]);
		await pause(500);
		assert.equal((await answers()).length, 3, "nothing is said to it after that");
	});

	it("ends when the same failure comes back twice", async () => {
		await begin(["Done.", "Done!", "Really done.", "Done, I say.", "Done."]);
		await aim();
		const goal = await over();
		assert.deepEqual([goal.over, goal.round], ["same", 3]);
	});

	it("ends when the agent is stopped, and when a person stops it while the checks run", async () => {
		await begin([callAnswer("bash", { command: "sleep 30" }), "Slept.", "Done.", "Done."], ["sleep 30"]);
		await aim();
		await pause(1_500);
		await t.host.root(
			async (ctx) => void (await (await ctx.get(SessionControl, { session })).stop({}, ctx)),
			context,
		);
		assert.equal((await over()).over, "stopped");
		await aim();
		await now((seen) => seen.standing === "running", "the checks");
		await asOwner((checks, ctx) => checks.stop({}, ctx));
		assert.equal((await over()).over, "stopped");
		await now((seen) => seen.standing !== "running", "no checks");
	});

	it("goes on after the server stopped while its checks ran", async () => {
		await begin(["Done.", fix(3), "It is 3."], ["sleep 2; npm test"]);
		await aim();
		await now((seen) => seen.standing === "running", "the checks");
		t = await t.restart(context);
		const goal = await over();
		assert.deepEqual([goal.over, goal.round, goal.why], ["reached", 2, null]);
	});

	it("wants commands, and one at a time", async () => {
		await begin([callAnswer("bash", { command: "sleep 5" }), "Done."], []);
		await assert.rejects(aim(), /noCommands/);
		await asOwner((checks, ctx) => checks.use({ commands: TESTS }, ctx));
		await aim();
		await assert.rejects(aim(), /going/);
	});
});

describe("an agent", () => {
	it("proposes commands, which run only once a person says yes, and gets the project's own result", async () => {
		await begin(
			[
				callAnswer("codemode", {
					code: `return await tools.tung__checks__propose({ commands: ["npm run check", "npm test"] });`,
				}),
				"What do you say?",
				callAnswer("codemode", {
					code: `const ran = await tools.tung__checks__run({}); await tools.bash({ command: "echo " + ran.state + " > ../ran.txt" });`,
				}),
				"It ran them.",
			],
			[],
		);
		await say("Suggest checks.");
		const asked = await now(({ proposed }) => proposed !== null, "the proposal");
		assert.deepEqual([asked.standing, asked.commands, asked.proposed], ["none", [], ["npm run check", "npm test"]]);
		assert.deepEqual(await asOwner((checks, ctx) => checks.suggested({}, ctx)), ["npm run check", "npm test"]);
		await asOwner((checks, ctx) => checks.use({ commands: asked.proposed ?? [] }, ctx));
		await now(({ proposed, commands }) => proposed === null && commands.length === 2, "the yes");
		await say("Run them.");
		const ran = await now(({ standing, at }) => standing === "failed" && at > 0, "the run");
		assert.match(ran.results[1]?.output ?? "", /expected 3, got 2/);
	});

	it("has the same checks in every session of the folder, each with its own result", async () => {
		await begin([], TESTS);
		await folder.write("3\n");
		await asPlugin((checks, ctx) => checks.run({ session }, ctx));
		const other = await sessionIn(t, owner, folder.root, []);
		const seen = await asPlugin((checks, ctx) => checks.standing({ session: sessionOf(other) }, ctx));
		assert.equal(seen.standing, "unknown");
		assert.equal(await standing(), "passed");
	});
});

it("finds the commands of a folder in every worktree, and for a folder below it", () => {
	const machine = "m" as MachineId;
	const named = (repository: string, below: string) => ({
		machine,
		repository,
		below,
		commands: [`in ${below}`],
		proposed: null,
	});
	const all = [named("/shop/.git", ""), named("/shop/.git", "web"), named("/other/.git", "")];
	const at = (repository: string, below: string) => projectOf(all, { machine, repository, below })?.commands[0];
	assert.equal(at("/shop/.git", "web/cart"), "in web");
	assert.equal(at("/shop/.git", "website"), "in ");
	assert.equal(at("/none/.git", ""), undefined);
});

it("keeps nothing of a folder whose commands were taken away, but that they were over those of the folder above", async () => {
	await begin([]);
	const kept = () =>
		t.host.root(
			async (ctx) => (await (await ctx.get(ChecksStore, {})).projects.all.page({}, 50, ctx)).items,
			context,
		);
	const [row] = await kept();
	assert.ok(row);
	await asOwner((checks, ctx) => checks.use({ commands: [] }, ctx));
	assert.deepEqual(await kept(), []);
	assert.equal(await standing(), "none");
	// As it was left before: gone with the next start, and one that says "none here" under commands isn't.
	const none = { ...row, commands: [], proposed: null };
	await t.host.root(async (ctx) => {
		const store = await ctx.get(ChecksStore, {});
		await store.putProject({ ...none, repository: "/old/.git" }, ctx);
		await store.putProject(row, ctx);
		await store.putProject({ ...none, below: "web" }, ctx);
	}, context);
	t = await t.restart(context);
	for (let tries = 0; tries < 50 && (await kept()).length === 3; tries++) await pause(100);
	assert.deepEqual((await kept()).map(({ repository, below }) => [repository, below]).sort(), [
		[row.repository, ""],
		[row.repository, "web"],
	]);
});

it("says why there can be none outside a repository", async () => {
	await writeFile(join(folder.root, "../note.txt"), "");
	session = await sessionIn(t, owner, join(folder.root, ".."), []);
	const seen = await now(({ problem }) => problem !== null, "the reason");
	assert.match(JSON.stringify(seen.problem), /noRepository/);
	assert.equal(seen.standing, "none");
});

it("offers its pills as Replies declares them", () => {
	assert.deepEqual(SessionActions, TheirActions);
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const action: TheirAction = { id: "a", says: "It does.", fits: async () => true };
	const _ours: SessionAction = action;
	const pill: TheirPill = {
		id: "a",
		title: { namespace: "a", key: "a", params: [] },
		icon: () => null,
		use: () => undefined,
	};
	const ours: PillAction = pill;
	const _back: TheirPill = ours;
	const read = ([entry]: ReturnType<typeof theirs>) => [
		entry?.token.name,
		(entry?.component as unknown as (props: object) => unknown)({ children: (one: unknown) => one }),
	];
	assert.deepEqual(read(offered([ours])), read(theirs([pill])));
	assert.deepEqual(read(offered([ours])), ["a", pill]);
});
