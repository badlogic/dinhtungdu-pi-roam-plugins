// Work that is proven by itself, on a real server with the real Drive and no page open: an agent of its own tries what
// another did. What it finds, what it is refused, what goes back, and what is nobody's to prove.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import type { Ctx, PiRoamPrincipal, Reference } from "@earendil-works/pi-roam/v1";
import { BACKGROUND_CONTEXT as context, type SessionId } from "@earendil-works/pi-roam/v1";
import { wishOf } from "../brief.ts";
import { Proof } from "../contract.server.ts";
import { agentOf } from "../where.ts";
import { faults } from "./faults.ts";
import { answers, COMMAND, does, FILES, judges, proves, type World, world, writes } from "./world.ts";

const COUNT = "Someone can ask how many things are on the list, and gets the right number";
const CLI = FILES.command["cli.js"];
const counting = (how: string) =>
	CLI.replace(
		'else if (what === "new")',
		`else if (what === "count") console.log(existsSync(file) ? ${how} : 0);\nelse if (what === "new")`,
	);
const RIGHT = counting('readFileSync(file, "utf8").trim().split("\\n").length');
const WRONG = counting('readFileSync(file, "utf8").split("\\n").length');
const WAY = [{ run: "node cli.js add tent" }, { run: "node cli.js add stove" }, { run: "node cli.js count" }];
const counted = (saw: string, held: boolean) => ({
	point: 1,
	steps: [
		{ n: 2, saw: "The tent is on the list", held: true },
		{ n: 4, saw, held },
	],
});

let w: World;
beforeEach(async () => {
	w = await world(FILES.command);
});
afterEach(() => w.close());

const settled = (session: SessionId, standing: string) =>
	w.onPage(
		session,
		(now, points) => (now.trying === null && points[0]?.standing === standing ? points : false),
		`the point to be ${standing}`,
	);
const agents = (session: SessionId) =>
	w.server.host.root(async (ctx) => {
		const agent = await agentOf(session, ctx);
		const read = async (list: typeof agent.subagents) => {
			const watched = await list.watch(ctx);
			await watched.stop();
			return watched.value.rows.map(({ name }) => name);
		};
		return { up: await read(agent.subagents), away: await read(agent.archivedSubagents) };
	}, context);

/** The agent that proved is put away, and its line is there. */
const gone = (session: SessionId) =>
	w.until(
		async () => (await w.round(session))?.state === "" && (await agents(session)).up.length === 0,
		"the agent to be put away",
	);

it("has another agent prove finished work by itself, by the app's own record", { timeout: 90_000 }, async () => {
	const session = await w.session([
		writes({ "cli.js": RIGHT }),
		judges([COUNT]),
		proves(COMMAND, WAY, [counted("It says 2", true)]),
	]);
	await w.say(session, "I want to see how many things I pack");
	const [point] = await settled(session, "proven");
	const steps = point?.last?.steps ?? [];
	assert.deepEqual(
		steps.map(({ did, saw }) => [did, saw]),
		[
			["Ran node cli.js add tent", "The tent is on the list"],
			["Ran node cli.js count", "It says 2"],
		],
	);
	assert.match(steps[1]?.read ?? "", /It ended with 0\.\n2/, "what was printed is the run's own");
	assert.ok((steps[1]?.picture?.width ?? 0) > 300, "and so is the picture");
	assert.equal(point?.text, COUNT);
	assert.notEqual(point?.last?.conversation, "");
	await gone(session);
	assert.deepEqual((await agents(session)).away, ["Proof"]);
	const [main = 0, ...proof] = Object.values(await w.spent(session));
	assert.ok(main > 0);
	assert.deepEqual(proof, [0], "what it cost is in the session's own figures, once");
	assert.deepEqual(await w.lines(session), ["done 1 proven of 1"]);
	assert.deepEqual(faults(w.server.errors), []);
});

it(
	"sends what failed back with the steps, tries it again once it is mended, and doesn't take its word",
	{ timeout: 90_000 },
	async () => {
		const session = await w.session([
			writes({ "cli.js": WRONG }),
			judges([COUNT]),
			// It can't prove its own, and what it ran before is no proof either.
			proves(COMMAND, WAY, [counted("It says 3, for two things", false)]),
			does(
				`const own = await tools.tung__checks__prove({ point: 1, steps: [{ did: "I ran it", saw: "2", held: true }] }).catch(String);
await tools.write({ path: "../said.txt", content: String(own) });
await tools.write({ path: "cli.js", content: ${JSON.stringify(RIGHT)} });`,
				"Mended.",
			),
			proves(COMMAND, WAY, [counted("It says 2", true)]),
		]);
		await w.say(session, "I want to see how many things I pack");
		await settled(session, "proven");
		await gone(session);
		assert.deepEqual(await w.lines(session), ["again 1 failed of 1", "done 1 proven of 1"]);
		const told = await w.told(session);
		assert.match(told, /one point failed/);
		assert.match(
			told,
			/2\. Ran node cli\.js count: It says 3, for two things \(this is wrong\)\n {3}Underneath:\n {3}It ended with 0\.\n {3}3/,
		);
		assert.match(await w.read("../said.txt"), /Who did the work can't prove it/);
		assert.deepEqual(faults(w.server.errors), []);
	},
);

it("tells the person after the third failure, and leaves it there", { timeout: 90_000 }, async () => {
	const failing = proves(COMMAND, WAY, [counted("It says 3, for two things", false)]);
	const session = await w.session([
		writes({ "cli.js": WRONG }),
		judges([COUNT]),
		failing,
		writes({ "cli.js": `${WRONG}\n` }, "Now it counts right."),
		failing,
		writes({ "cli.js": `${WRONG}\n\n` }, "Now it really does."),
		failing,
		answers("It still counts one too many. I would look at how the list is read."),
	]);
	await w.say(session, "I want to see how many things I pack");
	await w.until(async () => (await w.answers(session)).length === 4, "the fourth answer");
	assert.deepEqual(await w.lines(session), ["again 1 failed of 1", "again 1 failed of 1", "over 1 failed of 1"]);
	assert.match(await w.told(session), /third time, so stop here/);
	await settled(session, "failed");
	await gone(session);
});

it("has a mended fault fail on the state from before, by the same steps", { timeout: 90_000 }, async () => {
	await w.folder.write("cli.js", WRONG);
	await w.folder.git("commit", "-qam", "Count them");
	const before = await w.folder.git("rev-parse", "HEAD");
	const both = {
		point: 1,
		steps: [
			{ n: 2, saw: "It is on the list", held: true, before: { n: 2, saw: "It is on the list", held: true } },
			{ n: 4, saw: "It says 2", held: true, before: { n: 4, saw: "It says 3", held: false } },
		],
	};
	const session = await w.session(
		[
			writes({ "cli.js": RIGHT }),
			judges([{ text: "Two things are counted as two", mends: true }]),
			does(
				`const { points } = await tools.tung__checks__points({});
// It has nothing to change files with, and no shell.
for (const [name, args] of [["write", { path: "cli.js", content: "" }], ["bash", { command: "echo > cli.js" }], ["edit", { path: "cli.js", edits: [] }]])
	await Promise.resolve().then(() => tools[name](args)).catch(() => undefined);
const { run } = await tools.tung__drive__app__start({ plan: ${JSON.stringify(COMMAND)} });
await tools.tung__drive__app__use({ steps: ${JSON.stringify(WAY)} });
const steps = [{ n: 4, saw: "It says 2", held: true }];
const all = [
	{ run, steps },
	{ steps: [{ did: "I looked", saw: "2", held: true }] },
	{ run, steps: [{ ...steps[0], against: true }] },
].map((one) => tools.tung__checks__prove({ point: points[0].id, ...one }).catch(String));
return (await Promise.all(all)).join(" / ");`,
				"Not yet.",
			),
			proves(COMMAND, WAY, [both], { before }),
		].map((part, nth) => (nth === 2 ? { ...part, by: "proof" as const } : part)),
	);
	await w.say(session, "It counts one too many");
	const [point] = await settled(session, "unchecked");
	assert.deepEqual((await w.round(session))?.mends, [1]);
	assert.equal(await w.read("cli.js"), RIGHT);
	const tried = point?.last?.conversation ?? "";
	assert.match(
		JSON.stringify(await w.entries(session, tried as never)),
		/only the easy way.* \/ .*Take each step from a run of the app.* \/ .*first see it fail/,
	);
	assert.match(await w.told(session, tried), /Point 1: something was wrong before[\s\S]*Not put down yet: point 1/);
	assert.match(point?.last?.why ?? "", /ended before this was tried/);
	await w.prove(session);
	const [proven] = await settled(session, "proven");
	assert.deepEqual(
		proven?.last?.steps.map((step) => [step.before?.saw, step.saw]),
		[
			["It is on the list", "It is on the list"],
			["It says 3", "It says 2"],
		],
	);
	assert.match(proven?.last?.steps[1]?.before?.read ?? "", /\n3/);
});

it("says what can't be tried here, and never counts it as proven", { timeout: 90_000 }, async () => {
	const why = "It needs a real printer";
	const session = await w.session([
		writes({ "cli.js": RIGHT }),
		judges(["The list comes out of the printer"]),
		proves(COMMAND, [], [{ point: 1, unchecked: why }]),
	]);
	await w.say(session, "Print the list");
	const [point] = await settled(session, "unchecked");
	assert.equal(point?.last?.why, why);
	await gone(session);
	assert.deepEqual(await w.lines(session), ["done 0 proven of 1"]);
});

it(
	"leaves alone a question, words, work that isn't done and a project that switched it off",
	{ timeout: 90_000 },
	async () => {
		const rest = (session: SessionId, answers: number) =>
			w.until(async () => {
				const { answers: all, state } = await w.now(session);
				return all.length === answers && state !== "working" && (await w.round(session))?.state !== "looks";
			}, `${answers} answers`);
		const session = await w.session([
			answers("It lists what you pack."),
			writes({ "README.md": "# packlist\n\nMore words.\n", "test/list.test.js": "// more\n" }, "Written."),
			writes({ "cli.js": RIGHT }, "Shall it count things twice?"),
			judges([COUNT], { done: false }),
			answers("Then I leave it so. It counts now."),
			judges([], { seen: false }),
		]);
		for (const [nth, text] of ["What does it do?", "Write that down", "Count them", "No"].entries()) {
			await w.say(session, text);
			await rest(session, nth + 1);
			await new Promise((resolve) => setTimeout(resolve, 700));
			assert.deepEqual(await w.points(session), [], text);
			if (nth === 1)
				assert.notEqual((await w.round(session))?.looked, "", "words and tests need no model to say so");
		}

		const quiet = await w.session([writes({ "cli.js": `${RIGHT}\n` }), judges([COUNT])], "Quiet");
		await w.switched(quiet, false);
		await w.say(quiet, "Count them");
		await rest(quiet, 1);
		await new Promise((resolve) => setTimeout(resolve, 700));
		assert.deepEqual(await w.points(quiet), []);
	},
);

it("proves one session's work at a time on a machine", { timeout: 90_000 }, async () => {
	const parts = () => [
		writes({ "cli.js": RIGHT }),
		judges([COUNT]),
		proves(COMMAND, WAY, [counted("It says 2", true)]),
	];
	const [one, other] = [await w.session(parts(), "One"), await w.session(parts(), "Other")];
	await w.say(one, "Count them");
	await w.onPage(one, (now) => now.trying?.waits === false, "the first to be tried");
	await w.folder.git("commit", "-qam", "Count them");
	await w.folder.write("cli.js", CLI);
	await w.folder.git("commit", "-qam", "Don't");
	await w.say(other, "Count them");
	await w.onPage(other, (now) => now.trying?.waits === true, "the second to wait");
	await w.until(async () => (await w.round(other))?.state === "tries", "the second to be tried");
	assert.notEqual((await w.round(one))?.state, "tries");
	await w.onPage(
		other,
		(now, points) => now.trying === null && points[0]?.standing === "proven",
		"the second's proof",
	);
});

it("goes on after a restart of Pi in the middle of it, and leaves nothing running", { timeout: 90_000 }, async () => {
	const slow = [...WAY, { run: "sleep 6; echo rested", seconds: 20 }];
	const session = await w.session([
		writes({ "cli.js": RIGHT }),
		judges([COUNT]),
		proves(COMMAND, slow, [counted("It says 2", true)]),
	]);
	await w.say(session, "Count them");
	await w.onPage(session, (now) => now.trying?.waits === false, "it to be tried");
	await new Promise((resolve) => setTimeout(resolve, 3_000));
	assert.deepEqual(await w.points(session), ["untried"]);
	await w.restart();
	// Its script was cut off: the model hears that, and here it only ends its turn. What is missing is said once, then it is over.
	await settled(session, "unchecked");
	await gone(session);
	await w.prove(session);
	await settled(session, "proven");
});

it(
	"proves for another plugin what is said to be finished, where the project wants it",
	{ timeout: 90_000 },
	async () => {
		const session = await w.session([
			writes({ "cli.js": RIGHT }),
			judges([COUNT, "Nobody asked for this"], { done: false, seen: false }),
			proves(COMMAND, WAY, [counted("It says 2", true)]),
			judges([COUNT]),
			proves(COMMAND, WAY, [counted("It says 2", true)]),
		]);
		const of = { session };
		const proof = <T>(does: (proof: Reference<typeof Proof>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
			w.server.host.root(async (ctx) => does(await ctx.get(Proof, {}), ctx), context);
		const finished = async () => (await proof((held, ctx) => held.finished(of, ctx))).proves;
		const trying = async () => (await proof((held, ctx) => held.points(of, ctx))).trying;
		const settle = async () => (await proof((held, ctx) => held.settled(of, ctx))).points;
		await w.switched(session, false);
		await w.say(session, "Count them");
		await w.until(
			async () => (await w.now(session)).state !== "working" && (await w.answers(session)).length === 1,
			"it",
		);
		assert.equal((await proof((held, ctx) => held.on(of, ctx))).on, false);
		assert.equal(await finished(), false);
		await w.switched(session, true);
		assert.equal((await proof((held, ctx) => held.on(of, ctx))).on, true);
		// Said for it: whether anyone could notice, and whether it is done, is no longer a question.
		await proof((held, ctx) => held.say({ ...of, points: [COUNT] }, ctx));
		assert.equal(await finished(), true);
		assert.equal(await trying(), true);
		assert.equal(await finished(), true, "asked twice it is still one proof");
		const [point, other] = await settle();
		assert.deepEqual([point?.text, point?.standing, point?.steps.at(-1)?.saw], [COUNT, "proven", "It says 2"]);
		assert.ok(point?.steps.at(-1)?.picture?.path.startsWith("/") && point.machine !== "");
		assert.equal(other?.standing, "unchecked");
		assert.equal(await trying(), false);
		assert.equal(await finished(), true, "proven as it is: nothing is tried again");
		assert.equal(await trying(), false);
		await w.folder.write("README.md", "# Only words\n");
		await w.folder.write("cli.js", `${RIGHT}\n`);
		assert.equal(await finished(), true);
		await proof((held, ctx) => held.stop(of, ctx));
		assert.equal(await trying(), false);
		assert.equal((await settle())[0]?.standing, "stale");
	},
);

it("quotes a long wish by its beginning, where it says what is wanted", () => {
	assert.equal(wishOf("Count them"), "Count them");
	const long = wishOf(`Count them. ${"How work is done here. ".repeat(900)}`);
	assert.ok(long.startsWith("Count them.") && long.length < 6_100);
});
