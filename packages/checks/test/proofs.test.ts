// Points and their proof on a real server, with two real sessions and no page open: the one that did the work says what
// should be true, the other proves it. What is refused, what goes out of date, what is left after a restart and after a
// session is gone.
import assert from "node:assert/strict";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
	type SessionId,
	until,
} from "@earendil-works/pi-roam/v1";
import {
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { Proof } from "../contract.server.ts";
import { type Point, SessionChecks } from "../contract.ts";
import { KEPT_FOR } from "../points.ts";
import { ProofStore, TRIES } from "../proofs.ts";
import { agentIn, type Call } from "./agents.ts";
import { png } from "./png.ts";
import { at, shop } from "./shop.ts";

const PAY = "Someone can pay with Apple Pay from the cart";
const MAIL = "The receipt comes by mail";

let t: TestServer;
let owner: PagePerson;
let folder: Awaited<ReturnType<typeof shop>>;
let seen: string;
beforeEach(async () => {
	folder = await shop();
	// Beside the repository, as whatever drives an app leaves it.
	seen = join(folder.root, "..", "seen");
	await mkdir(seen);
	await writeFile(join(seen, "cart.png"), png(390, 844));
	await writeFile(join(seen, "orders.txt"), "1 | paid | 83.00\nDB_PASSWORD=hunter2\n");
	await writeFile(join(seen, "empty.txt"), "\n");
	t = await testServer({ plugins: [at("../"), TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
});
afterEach(async () => {
	await t?.close(context);
	await folder.gone();
});

const agent = (...calls: readonly Call[]) => agentIn(t, owner, folder.root, seen, calls);
const asPlugin = <T>(does: (proof: Reference<typeof Proof>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
	t.host.root(async (ctx) => does(await ctx.get(Proof, {}), ctx), context);
const standings = async (session: SessionId) =>
	(await asPlugin((proof, ctx) => proof.points({ session }, ctx))).points.map(({ standing }) => standing);
const ask = (session: SessionId, by: SessionId) => asPlugin((proof, ctx) => proof.prove({ session, by }, ctx));
/** The points as the person's page has them, once they are as `holds` says. */
const shown = async (session: SessionId, holds: (points: readonly Point[]) => boolean, what: string) =>
	(await t.client(owner, context)).root(
		async (ctx) => until((await ctx.get(SessionChecks, { session })).points, holds, within(what, ctx)),
		context,
	);

it("has another session prove what the one that did the work said, by what there is to look at", async () => {
	const cart = { did: "Press Pay", saw: "The sheet of Apple Pay", held: true, picture: join(seen, "cart.png") };
	const mail = { did: "Pay", saw: "No mail came", held: false, read: join(seen, "orders.txt") };
	const writer = await agent(
		["points", { points: [PAY, MAIL] }],
		["prove", { point: 1, steps: [cart] }],
		["points", {}],
		["points", { points: [PAY] }],
	);
	const prover = await agent(
		["prove", { point: 1, steps: [cart] }],
		["points", {}],
		["prove", { point: 1, steps: [{ ...cart, picture: undefined }] }],
		["prove", { point: 1, steps: [{ ...cart, read: join(seen, "empty.txt") }] }],
		["prove", { point: 1, steps: [cart] }],
		["prove", { point: 2, steps: [cart, mail] }],
		["points", { points: ["All is well"] }],
	);
	assert.match((await writer.next()).next, /They are said/);
	assert.deepEqual(await standings(writer.session), ["untried", "untried"]);
	assert.match((await writer.next()).next, /Who did the work can't prove it/);
	assert.match((await prover.next()).next, /Who did the work can't prove it/, "nobody asked it to");
	await assert.rejects(ask(writer.session, writer.session), /Who did the work/);
	await ask(writer.session, prover.session);
	const read = await prover.next();
	assert.deepEqual(
		[(read.points as Point[]).map(({ text }) => text), /change none/.test(read.next)],
		[[PAY, MAIL], true],
	);
	assert.match((await prover.next()).next, /nothing to look at/i);
	assert.match((await prover.next()).next, /empty\.txt: it is empty/);
	assert.deepEqual(await standings(writer.session), ["untried", "untried"], "none of it counted");
	assert.deepEqual(await prover.next(), { kept: true, standing: "proven", next: "" });
	assert.equal((await prover.next()).standing, "failed");
	assert.match((await prover.next()).next, /say none/);
	assert.deepEqual(await standings(writer.session), ["proven", "failed"]);

	const [pay, receipt] = (await shown(writer.session, (points) => points[1]?.standing === "failed", "the proof")) as [
		Point,
		Point,
	];
	assert.deepEqual([pay.last?.by, pay.last?.steps[0]?.picture?.width], [prover.session, 390]);
	assert.equal(receipt.last?.steps[1]?.read, "1 | paid | 83.00\nDB_PASSWORD=•••");
	const shelf = join(pay.last?.steps[0]?.picture?.path ?? "", "..");
	assert.ok(shelf.endsWith(`/${writer.session}/proof`), shelf);
	assert.equal((await readdir(shelf)).length, 2, "of what was refused nothing stays");
	// The one that did it learns what went wrong, and can't write it away.
	const told = (await writer.next()).points as { note: string }[];
	assert.equal(told[1]?.note, "Pay: No mail came");
	assert.match((await writer.next()).next, /It stays, in the same words/);

	// Other files: out of date, and proven again once they are back. The page follows by itself.
	await folder.write("5\n");
	assert.deepEqual(await standings(writer.session), ["stale", "stale"]);
	await shown(writer.session, (points) => points[0]?.standing === "stale", "out of date");
	await folder.write("2\n");
	assert.deepEqual(await standings(writer.session), ["proven", "failed"]);

	// Old ones go, their pictures with them; so do those of a session that is gone.
	await t.host.root(async (ctx) => {
		const store = await ctx.get(ProofStore, {});
		const { items } = await store.tries.of.page({ session: writer.session }, TRIES, ctx);
		const [first] = items;
		if (first === undefined) throw new Error("no tries");
		await store.putTry({ ...first, at: Date.now() - KEPT_FOR - 1 }, ctx);
	}, context);
	t = await t.restart(context);
	for (let tries = 0; (await readdir(shelf)).length > 1 && tries < 100; tries++)
		await new Promise((r) => setTimeout(r, 50));
	assert.equal((await readdir(shelf)).length, 1);
	assert.equal((await standings(writer.session)).filter((standing) => standing === "untried").length, 1);
});

it("shows a mended fault by the same steps before and after, and refuses a proof on files that changed", async () => {
	const before = await folder.git("rev-parse", "HEAD");
	await folder.write("3\n");
	const step = { did: "Open the cart", saw: "3 in all", held: true, picture: join(seen, "cart.png") };
	const was = { saw: "2 in all", held: false, picture: join(seen, "cart.png") };
	const writer = await agent(["points", { points: ["The cart counts right", "It works on an iPhone"] }]);
	const prover = await agent(
		["points", {}],
		["prove", { point: 1, before, steps: [{ ...step, before: { ...was, held: true } }] }],
		["prove", { point: 1, before, steps: [{ ...step, before: was }] }],
		["prove", { point: 2, unchecked: "It needs a real iPhone" }],
		["prove", { point: 1, steps: [step] }],
		["points", {}],
	);
	const other = await agent(["points", { points: ["The other work is done"] }]);
	await writer.next();
	await other.next();
	await ask(writer.session, prover.session);
	await assert.rejects(ask(writer.session, other.session), /Who did the work/, "it has work of its own");
	await prover.next();
	assert.match((await prover.next()).next, /went well too/);
	assert.equal((await prover.next()).standing, "proven");
	assert.equal((await prover.next()).standing, "unchecked");
	const [fault] = (await shown(writer.session, (points) => points[0]?.standing === "proven", "the proof")) as [Point];
	assert.deepEqual([fault.last?.steps[0]?.before?.saw, fault.last?.steps[0]?.before?.held], ["2 in all", false]);
	// Whoever proves changes nothing, itself or by the way.
	await folder.write("4\n");
	assert.match((await prover.next()).next, /aren't those you began on/);
	assert.match((await prover.next()).next, /aren't those you began on/);
	assert.deepEqual(await standings(writer.session), ["stale", "unchecked"]);
	assert.deepEqual(await standings(other.session), ["untried"], "two sessions, each its own");
});
