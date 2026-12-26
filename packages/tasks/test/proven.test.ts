// What comes of a piece that says it is done, on a real server with the real `tung.checks` and `tung.drive`, and no page open:
// it is on main once it was tried in the running app, goes back to its session where a point failed, and is held up by
// nothing that can't be tried.
process.env.TASKS_GATHER_MS = "500";
process.env.TASKS_LOOK_MS = "2000";

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { COMMAND, FILES, judges, proves, provider, proving } from "./voices.ts";
import { type World, world } from "./world.ts";

const COUNT = "Someone can ask how many things are on the list, and gets the right number";
const PRINTS = "The list comes out of the printer";
const NO_PRINTER = "There is no printer here";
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
const fails = () => proves(COMMAND, WAY, [counted("It says 3, for two things", false)]);
const holds = () => proves(COMMAND, WAY, [counted("It says 2", true)]);
const DONE = ["finish", { note: "It counts what you pack." }] as const;

describe("a piece that says it is done", { concurrency: 1 }, () => {
	let w: World;
	let voices: Awaited<ReturnType<typeof provider>>;
	before(async () => {
		voices = await provider();
		w = await world(["checks", "drive", voices.folder]);
	});
	after(async () => {
		await w?.close();
		await voices?.gone();
	});
	const start = (title: string, points?: readonly string[]) =>
		["start", { pieces: [{ title, brief: "Say how many there are.", ...(points && { points }) }] }] as const;

	it("is done and on main once it was tried, and says what couldn't be", { timeout: 60_000 }, async () => {
		const shop = await proving(w, "Shop", FILES.command, [
			judges([COUNT, PRINTS]),
			proves(COMMAND, WAY, [counted("It says 2", true), { point: 2, unchecked: NO_PRINTER }]),
		]);
		const came = await w.leave("Count", ...shop.writes({ "cli.js": RIGHT }), DONE);
		const [begun] = await shop.lead(start("Count", [COUNT, PRINTS]));
		assert.ok(begun?.ok, begun?.no);
		const finished = (await came()).at(-1);
		assert.match(finished?.ok?.next, /another agent then tries it/);
		const trying = await shop.piece(1, "working");
		assert.equal(trying.proof, "trying");
		assert.doesNotMatch(await shop.main("cli.js"), /count/, "nothing is on main before");
		assert.match((await shop.lead(["read", {}]))[0]?.ok.tasks[0].says, /another agent tries it/);

		const done = await shop.piece(1, "done");
		assert.equal(done.proof, "over");
		assert.deepEqual(
			done.points.map(({ standing, note }) => [standing, note]),
			[
				["proven", "It says 2"],
				["unchecked", NO_PRINTER],
			],
		);
		assert.match(await shop.main("cli.js"), /count/);
		const [picture] = done.pictures;
		assert.equal(picture?.now.path, done.points[0]?.picture);
		assert.ok(picture !== undefined && existsSync(picture.now.path));
		assert.equal(picture.place, shop.conversation, "a copy of its own, that stays when the session goes");

		const news = await shop.entries("news", 1);
		assert.match(news[0]?.text ?? "", /1 of 2 proven\.\n\s+- not checked: The list comes out of the printer/);
		const [looked, shown] = await shop.lead(["look", { task: 1 }], ["show", { tasks: [1] }]);
		assert.match(looked?.ok.proof, /not checked/);
		assert.equal(looked?.ok.points.length, 2);
		assert.equal(shown?.ok.shown.length, 1, shown?.no);
		assert.match((await shop.entries("news", 1))[0]?.text ?? "", /show\(\{ tasks: \[1\] \}\)/);
	});

	it(
		"goes back to its session where a point failed, and is done once that is mended",
		{ timeout: 60_000 },
		async () => {
			const camp = await proving(w, "Camp", FILES.command, [judges([COUNT]), fails(), holds()]);
			const first = await w.leave("Pack", ...camp.writes({ "cli.js": WRONG }), DONE);
			await camp.lead(start("Pack"));
			await first();
			const mends = await w.leave("Pack", ...camp.writes({ "cli.js": RIGHT }));
			await mends();
			const done = await camp.piece(1, "done");
			assert.deepEqual(
				done.points.map(({ text, standing, note }) => [text, standing, note]),
				[[COUNT, "proven", "It says 2"]],
				"its points are drawn from its brief",
			);
			assert.match(await camp.main("cli.js"), /trim\(\)\.split/);
			assert.equal((await camp.entries("news", 1)).length, 1, "nobody heard of what was mended by itself");
		},
	);

	it("isn't done, and not on main, where it can't be mended", { timeout: 60_000 }, async () => {
		const bay = await proving(w, "Bay", FILES.command, [judges([COUNT]), fails()], {
			words: ["Done.", "I can't find why."],
		});
		await w.leave("Sum", ...bay.writes({ "cli.js": WRONG }), DONE);
		await bay.lead(start("Sum", [COUNT]));
		const stuck = await bay.piece(1, "needs");
		assert.equal(stuck.trouble, "failed");
		assert.match(stuck.note, /isn't true: It says 3, for two things$/);
		assert.doesNotMatch(await bay.main("cli.js"), /count/);
		assert.match(
			(await bay.entries("news", 1))[0]?.text ?? "",
			/says it is done, but isn't[\s\S]*Its session says: I can't find why\./,
		);
	});

	it(
		"is done at once where there is nothing to try, and openly unproven where trying breaks",
		{ timeout: 60_000 },
		async () => {
			const wood = await proving(w, "Wood", FILES.command, [
				{ by: "look", says: ["I am no JSON."] },
				{ by: "look", says: ["Nor am I."] },
			]);
			const words = await w.leave("Words", ...wood.writes({ "README.md": "# More words" }), DONE);
			await wood.lead(start("Words", [COUNT]));
			assert.match((await words()).at(-1)?.ok?.next, /on the main branch/);
			assert.equal((await wood.piece(1, "done")).proof, "");
			await w.leave("Blind", ...wood.writes({ "cli.js": RIGHT }), DONE);
			await wood.lead(start("Blind"));
			const blind = await wood.piece(2, "done");
			assert.equal(blind.proof, "over");
			assert.match(await wood.main("cli.js"), /count/);
			assert.match((await wood.entries("news", 2)).at(-1)?.text ?? "", /NOT PROVEN/);
		},
	);

	it("goes on with its proof after a restart of Pi", { timeout: 60_000 }, async () => {
		const lake = await proving(w, "Lake", FILES.command, [judges([COUNT]), holds(), holds()]);
		const came = await w.leave("Tell", ...lake.writes({ "cli.js": RIGHT }), DONE);
		await lake.lead(start("Tell", [COUNT]));
		await came();
		await w.restart();
		const done = await lake.piece(1, "done");
		assert.equal(done.proof, "over");
		assert.match(await lake.main("cli.js"), /count/);
	});
});

it(
	"goes on as ever without Drive: its own pictures are asked for, and it lands by its word",
	{ timeout: 60_000 },
	async () => {
		const voices = await provider();
		const w = await world(["checks", voices.folder]);
		try {
			const shop = await proving(w, "Shop", FILES.command, []);
			const came = await w.leave("Count", ...shop.writes({ "cli.js": RIGHT }), DONE);
			await shop.lead(["start", { pieces: [{ title: "Count", brief: "It.", points: [COUNT] }] }]);
			assert.match((await came()).at(-1)?.ok?.next, /on the main branch/);
			const done = await shop.piece(1, "done");
			assert.equal(done.proof, "");
			assert.doesNotMatch((await shop.entries("news", 1))[0]?.text ?? "", /proven/i);
		} finally {
			await w.close();
			await voices.gone();
		}
	},
);
