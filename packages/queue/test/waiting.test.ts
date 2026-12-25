// The messages that wait, on a real server with a real session whose agent works until it is let go: changed, put in
// another order and sent now, each once; what the agent took is left alone; another person's is out of reach; and what
// Pi does with them when the agent stops, fails, or Pi starts anew.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	type ThingId,
	ThingsList,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { conversationId, inputMentions, saidParts } from "@earendil-works/pi-roam/v1/harness";
import type { ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import {
	AgentConversation,
	AgentKind,
	type SendPart,
	SessionMention,
	SessionWorkspace,
} from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	person,
	ROOT_CONVERSATION,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { Waiting } from "../waiting.ts";
import { type Item, waitingOf } from "../waiting-line.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const conversation = ROOT_CONVERSATION;
type Held = Item & { readonly content: readonly { readonly type: string; readonly text?: string }[] };
type Docs = {
	readonly docs: {
		readonly "pi.inbox"?: { readonly items: readonly Held[] };
		readonly "pi.live"?: { readonly run?: unknown; readonly runFailure?: { readonly reason: string } };
	};
	readonly entries: readonly {
		readonly kind: string;
		readonly data?: unknown;
		readonly model?: readonly { readonly role: string; readonly content: Held["content"] }[];
	}[];
} | null;

let t: TestServer;
let ann: PagePerson;
let folder: string;
let pi: WorkspaceId;
let session: SessionId;
let provider: ProviderId;
let machine: MachineId;

const release = () => writeFile(join(folder, "go"), "");

beforeEach(async () => {
	folder = await realpath(await mkdtemp(join(tmpdir(), "queue-waiting-")));
	t = await testServer({ plugins: [at("../"), TEST_MODEL_PROVIDER], leaveOut: ["onboarding"] }, context);
	ann = await machineOwner(t, context);
	const script = [
		callAnswer("bash", { command: `until [ -e ${join(folder, "go")} ]; do sleep 0.05; done` }),
		"All done.",
		"And that.",
		"More.",
	];
	await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		pi = await things.pi({}, ctx);
		const machines = await ctx.get(ThingsList, { workspace: pi, kind: ThisDevice.name, from: "" });
		const { rows } = await until(machines.list, (now) => now.rows.length > 0, within("this device", ctx));
		machine = rows[0]?.thing as string as MachineId;
		provider = await testModelProvider(t, { workspace: pi, by: ann, script }, context);
		const made = await makeWorkspace(
			things,
			SessionWorkspace,
			{
				workspace: pi,
				name: "Cart",
				input: {
					model: { provider, model: ids.model("faux-1"), thinking: "off" },
					location: { kind: "folder", location: { machine, folder: folder as FolderPath } },
				},
				by: { kind: "person", person: ann.person },
			},
			ctx,
		);
		session = sessionOf(made.workspace);
	}, context);
});
afterEach(async () => {
	await release();
	await t?.close(context);
	await rm(folder, { recursive: true, force: true });
});

const times = (text: string, words: string) => text.split(words).length - 1;
const as = async <T>(who: PagePerson, does: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
	(await t.client(who, context)).root(does, context);
const say = (text: string | readonly SendPart[], whenBusy: "steer" | "followUp" = "followUp", who = ann) =>
	as(who, async (ctx) =>
		(await ctx.get(AgentConversation, { session, conversation })).submit!(
			{ parts: typeof text === "string" ? [text] : [...text], whenBusy, requestId: crypto.randomUUID() },
			ctx,
		),
	);
const view = (holds: (now: NonNullable<Docs>) => boolean, what: string) =>
	as(ann, async (ctx) => {
		const feed = await ctx.get(AgentConversation, { session, conversation });
		return (await until(
			feed.view!,
			(now) => now !== null && holds(now as NonNullable<Docs>),
			within(what, ctx),
		)) as NonNullable<Docs>;
	});
const works = (now: NonNullable<Docs>) => now.docs["pi.live"]?.run !== undefined;
const queue = (now: NonNullable<Docs>) => now.docs["pi.inbox"]?.items ?? [];
const wordsOf = ({ content, entry }: { readonly content: Held["content"]; readonly entry?: unknown }) =>
	saidParts(content, entry as { kind: string } | undefined)
		.map(({ text }) => text ?? "")
		.join("");
const waiting = async (who = ann) => {
	const now = await view(() => true, "the queue");
	return waitingOf(queue(now), who.person, works(now)) as readonly Held[];
};
const words = async () => (await waiting()).map(wordsOf);
/** What people said to the agent, as it got it. */
const heard = async () =>
	(await view((now) => !works(now), "the end")).entries.flatMap((entry) => {
		const message = entry.model?.[0];
		return message?.role === "user" ? [wordsOf({ content: message.content, entry })] : [];
	});
const line = <T>(
	does: (held: Awaited<ReturnType<typeof get>>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
	who = ann,
): Promise<T> => as(who, async (ctx) => does(await get(ctx), ctx));
const get = (ctx: Ctx<PiRoamPrincipal>) => ctx.get(Waiting, { session, conversation });
const begin = async (...queued: string[]) => {
	await say("Begin");
	await view((now) => works(now) && now.entries.length > 1, "the work");
	for (const each of queued) await say(each);
	return (await waiting()).map(({ id }) => id);
};

it("changes a message in its place, puts them in another order, and the agent gets each once", async () => {
	const [first = 0, second = 0, third = 0] = await begin("One", "Two", "Three");
	const cart = { kind: "mention", type: SessionMention.name, subject: { session }, label: "Cart" } as const;
	assert.equal(
		await line((held, ctx) => held.change!({ item: second, parts: ["Two, as in ", cart, "."] }, ctx)),
		"done",
	);
	const now = await waiting();
	assert.deepEqual(
		now.map(({ id }) => id),
		[first, second, third],
	);
	assert.deepEqual(now.map(wordsOf), ["One", "Two, as in @Cart.", "Three"]);
	const [mention] = inputMentions(now[1]?.mode === "write" ? undefined : now[1]?.entry);
	assert.deepEqual([mention?.label, mention?.at, mention?.end], ["Cart", 11, 16]);
	await line((held, ctx) => held.order!({ items: [third, first, second] }, ctx));
	assert.deepEqual(await words(), ["Three", "One", "Two, as in @Cart."]);
	// Again, as after an answer that was lost on its way: the same.
	await line((held, ctx) => held.order!({ items: [third, first, second] }, ctx));
	await release();
	assert.deepEqual(await heard(), ["Begin", "Three", "One", "Two, as in @Cart."]);
	assert.deepEqual(await words(), []);
	assert.deepEqual(t.errors, []);
});

/** A picture wider than a model takes, as a screenshot of a large screen is. */
function widePicture(): Buffer {
	const [width, height] = [2400, 40];
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data]);
		const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
		size.writeUInt32BE(data.length);
		sum.writeUInt32BE(crc32(body));
		return Buffer.concat([size, body, sum]);
	};
	const head = Buffer.alloc(13);
	head.writeUInt32BE(width, 0);
	head.writeUInt32BE(height, 4);
	// Eight bits, grey.
	head[8] = 8;
	const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	const rows = deflateSync(Buffer.alloc((width + 1) * height, 0));
	return Buffer.concat([signature, chunk("IHDR", head), chunk("IDAT", rows), chunk("IEND", Buffer.alloc(0))]);
}

it("holds what the same message holds that Pi sends, whatever it names", async () => {
	await writeFile(join(folder, "wide.png"), widePicture());
	await writeFile(join(folder, "notes.txt"), "Two of three are done.");
	const file = (name: string) =>
		({
			kind: "mention",
			type: "pi.files.file",
			subject: { machine, path: join(folder, name) },
			label: name,
		}) as unknown as SendPart;
	const cart = { kind: "mention", type: SessionMention.name, subject: { session }, label: "Cart" } as const;
	await mkdir(join(folder, ".pi", "prompts"), { recursive: true });
	await writeFile(join(folder, ".pi", "prompts", "review.md"), "Read $1 and say what is wrong in it.");
	const messages: readonly (readonly SendPart[])[] = [
		["Only words,\n\nin two parts"],
		["As in ", cart, ", and ", file("notes.txt"), ": how many are left?"],
		[file("wide.png"), " too wide? And ", file("not-there.txt")],
		["/review notes.txt"],
	];
	const first = await begin(...messages.map((_, at) => `${at}`));
	for (const parts of messages) await say(parts);
	for (const [at, parts] of messages.entries())
		assert.equal(await line((held, ctx) => held.change!({ item: first[at]!, parts: [...parts] }, ctx)), "done");
	await release();
	await view((now) => queue(now).length === 0 && !works(now), "all of it");
	// As they stand in the conversation. Of what a message names Pi tells how long each part is, not the part itself.
	const { items } = await as(ann, async (ctx) =>
		(await ctx.get(AgentConversation, { session, conversation })).entries!({ limit: 50, order: "ascending" }, ctx),
	);
	const inputs = (items as unknown as NonNullable<Docs>["entries"])
		.filter(({ model }) => model?.[0]?.role === "user")
		.map(({ kind, data, model }) => ({ kind, data, content: model?.[0]?.content }))
		.slice(1);
	assert.deepEqual(inputs.slice(0, 4), inputs.slice(4));
	const all = JSON.stringify(inputs);
	for (const words of ['"emptied":{"type":"text","chars":22}', '"emptied":{"type":"image"}', "Read notes.txt and say"])
		assert.equal(times(all, words), 2, words);
});

it("sends one now, into the work under way, and leaves the rest waiting", async () => {
	const [, second = 0] = await begin("One", "Two");
	await say("Steered", "steer");
	assert.equal(await line((held, ctx) => held.now!({ item: second }, ctx)), "done");
	assert.deepEqual(await words(), ["One"]);
	await release();
	const all = await heard();
	assert.deepEqual(all, ["Begin", "Steered", "Two", "One"]);
	// Into the run: "All done." came after it, and before the one that waited.
	const { entries } = await view((now) => !works(now), "the end");
	const texts = entries.map((entry) => JSON.stringify(entry.model ?? ""));
	const place = (text: string) => texts.findIndex((each) => each.includes(text));
	assert.ok(place("Two") < place("All done.") && place("All done.") < place('"One"'));
});

it("says so when the agent has taken one, and neither changes nor sends anything", async () => {
	const [first = 0] = await begin("One");
	await release();
	assert.deepEqual(await heard(), ["Begin", "One"]);
	assert.equal(await line((held, ctx) => held.change!({ item: first, parts: ["Other"] }, ctx)), "gone");
	assert.equal(await line((held, ctx) => held.now!({ item: first }, ctx)), "gone");
	await line((held, ctx) => held.order!({ items: [first] }, ctx));
	// Nothing waits: there is nothing to go on with either.
	await line((held, ctx) => held.goOn!(ctx));
	assert.deepEqual(await heard(), ["Begin", "One"]);
});

it("changes only what the person sent themselves", async () => {
	const kim = await person(t, { name: "Kim", in: [pi, session as unknown as WorkspaceId] }, context);
	const [first = 0] = await begin("One");
	await say("Kim's", "followUp", kim);
	const [hers] = await waiting(kim);
	assert.deepEqual(await words(), ["One"]);
	assert.equal(await line((held, ctx) => held.change!({ item: hers?.id ?? 0, parts: ["Mine"] }, ctx)), "gone");
	assert.equal(await line((held, ctx) => held.now!({ item: hers?.id ?? 0 }, ctx)), "gone");
	assert.equal(await line((held, ctx) => held.change!({ item: first, parts: ["Hers"] }, ctx), kim), "gone");
	await say("Two");
	const [, second = 0] = (await waiting()).map(({ id }) => id);
	await line((held, ctx) => held.order!({ items: [second, hers?.id ?? 0, first] }, ctx));
	await release();
	assert.deepEqual(await heard(), ["Begin", "Two", "Kim's", "One"]);
	// Someone who only looks on is told no.
	const eve = await person(t, { name: "Eve", in: [pi, session as unknown as WorkspaceId], role: "viewer" }, context);
	await assert.rejects(line((held, ctx) => held.goOn!(ctx), eve));
});

it("keeps them when the agent fails, and goes on with them once asked", async () => {
	const [first = 0] = await begin("One", "Two");
	const workspace = session as unknown as WorkspaceId;
	const model = (chosen: ProviderId) =>
		as(ann, async (ctx) => {
			const listed = await ctx.get(ThingsList, { workspace, kind: AgentKind.name, from: "" });
			const { rows } = await until(listed.list, (now) => now.rows.length > 0, within("the agent", ctx));
			const agent = await ctx.get(AgentKind.contract, { workspace, thing: rows[0]?.thing as never });
			const set = { provider: chosen, model: ids.model("faux-1"), thinking: "off" } as const;
			return agent.setModel!({ model: set, conversation }, ctx);
		});
	// The model is gone in the middle of the work, as with a key taken back.
	await t.host.root(
		async (ctx) => (await ctx.get(Things, {})).remove({ thing: provider as unknown as ThingId }, ctx),
		context,
	);
	await release();
	const failed = await view((now) => now.docs["pi.live"]?.runFailure !== undefined, "the failure");
	assert.equal(works(failed), false);
	assert.deepEqual(await words(), ["One", "Two"]);
	assert.equal(await line((held, ctx) => held.change!({ item: first, parts: ["One, changed"] }, ctx)), "done");
	assert.equal((await heard()).length, 1, "nothing goes by itself");
	await model(await testModelProvider(t, { workspace: pi, by: ann, script: ["", "All done."] }, context));
	await line((held, ctx) => held.goOn!(ctx));
	await line((held, ctx) => held.goOn!(ctx));
	await view((now) => queue(now).length === 0 && !works(now), "the rest");
	assert.deepEqual(await heard(), ["Begin", "One, changed", "Two"]);
});

it("gives them back for the message field when the person stops the agent, as Pi does", async () => {
	await begin("One", "Two");
	const returned = await as(ann, async (ctx) => {
		const feed = await ctx.get(AgentConversation, { session, conversation });
		await feed.abort!(ctx);
		return until(feed.returned!, (rows) => rows.length === 2, within("what waited", ctx));
	});
	assert.deepEqual(
		returned.map(({ said }) => said),
		["One", "Two"],
	);
	assert.deepEqual(await words(), []);
	assert.deepEqual(await heard(), ["Begin"]);
});

it("has them in their order after Pi starts anew", async () => {
	const [first = 0, second = 0] = await begin("One", "Two");
	await line((held, ctx) => held.order!({ items: [second, first] }, ctx));
	await line((held, ctx) => held.change!({ item: first, parts: ["One, changed"] }, ctx));
	t = await t.restart(context);
	assert.deepEqual(await words(), ["Two", "One, changed"]);
	await release();
	await view((now) => queue(now).length === 0 && !works(now), "the rest");
	assert.deepEqual(await heard(), ["Begin", "Two", "One, changed"]);
	assert.equal(conversationId(conversation), 1);
});
