// Quiet automations on a real server: a run with nothing new ends without an answer, so its session is as read as it
// was; whatever else happens is answered or fails as ever. No page is open in any of them.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	createHost,
	defineFacet,
	type Facet,
	type Host,
	method,
	obj,
	openStore,
	type PiRoamPrincipal,
	Server,
	sessionOf,
	sqliteBackend,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { callerKey, makeThing, makeWorkspace, openNodeSqliteDatabase, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, type SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	callsAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { AutomationId, AutomationKind, SaidEntry } from "../contract.ts";
import { automationsPlugin } from "../plugin.ts";
import { quietOnes } from "../quiet.ts";
import { told } from "../said.ts";
import { RowsV1, RowsV2, Store, type Stored, StoredV1, StoredV2, serveStore } from "../store.ts";
import { faults } from "./faults.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
process.env.AUTOMATIONS_LOOK_MS = "200";

const TOOL = "tools.tung__automations__automation__nothing_new({})";
const NOTHING = callAnswer("codemode", { code: `return await ${TOOL};` });

describe("a run in a session", () => {
	let t: TestServer;
	let owner: PagePerson;
	let chosen: WorkspaceId;
	beforeEach(async () => {
		t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
		owner = await machineOwner(t, context);
	});
	afterEach(() => t?.close(context));

	const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> => t.host.root(fn, context);
	/** A session whose model says `script`, one after the other. */
	const begin = (script: readonly string[]) =>
		asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const by = { kind: "person", person: owner.person } as const;
			const provider = await testModelProvider(t, { workspace: pi, by: owner, script: [...script] }, context);
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const input = { folder: "/tmp", model };
			const { workspace } = await makeWorkspace(things, Project, { workspace: pi, name: "Shop", input, by }, ctx);
			const made = { workspace, name: "Watch", input: {}, by };
			chosen = (await makeWorkspace(things, SessionWorkspace, made, ctx)).workspace;
		});
	/** One runs in it; how it went. */
	const ran = (quiet: boolean) =>
		asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const by = { kind: "person", person: owner.person } as const;
			const input = {
				prompt: "Look at the errors.",
				when: { kind: "daily", time: "09:00" },
				zone: "UTC",
				...(quiet ? { quiet } : {}),
			} as const;
			const { thing } = await makeThing(
				things,
				AutomationKind,
				{ workspace: chosen, name: "Errors", input, by },
				ctx,
			);
			const at = Date.now();
			const store = await ctx.get(Store, {});
			await store.take({ thing, id: `${thing}:${at}`, at, byHand: true }, ctx);
			for (;;) {
				const now = (await store.rows.one.page({ thing }, 1, ctx)).items[0]?.now;
				if (now?.last) return { ...now.last, nothings: now.nothings };
				await new Promise((resolve) => setTimeout(resolve, 50));
			}
		});
	const answers = () =>
		asServer(async (ctx) => {
			const control = await ctx.get(SessionControl, { session: sessionOf(chosen) });
			return (await control.answer({ entries: 100 }, ctx)).answers.map(({ text }) => text);
		});
	/** The time of the newest answer, once the session's row is at rest: a person who read up to it has it read. */
	const answeredAt = () =>
		asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			for (;;) {
				const [facts] = await things.factsOf({ rows: [chosen] }, ctx);
				const { run, answeredAt } = facts?.summary as Partial<SessionSummary>;
				if (run !== "busy") return answeredAt;
				await new Promise((resolve) => setTimeout(resolve, 50));
			}
		});

	it("is done without an answer when it is quiet and has nothing new, and speaks up when it has", async () => {
		await begin(["All fine.", NOTHING, "Two new errors."]);
		await ran(false);
		const read = await answeredAt();
		assert.ok(read !== undefined && read > 0);
		const { how, why, nothings } = await ran(true);
		assert.deepEqual({ how, why }, { how: "done", why: "" });
		assert.deepEqual(
			nothings.map(({ session }) => session),
			[chosen],
			"found again in its list",
		);
		assert.deepEqual(await answers(), ["All fine."]);
		assert.equal(await answeredAt(), read, "as read as it was");
		assert.equal((await ran(true)).how, "done");
		assert.deepEqual(await answers(), ["All fine.", "Two new errors."]);
		assert.ok(((await answeredAt()) ?? 0) > read, "unread for who had read it");
		assert.deepEqual(faults(t.errors), []);
	});

	it("answers where it isn't quiet, whatever its agent calls", async () => {
		await begin([NOTHING, "Nothing new."]);
		assert.equal((await ran(false)).how, "done");
		assert.deepEqual(await answers(), ["Nothing new."]);
	});

	it("goes on where something failed in the step that said so", async () => {
		await begin([
			callsAnswer([
				{ tool: "codemode", args: { code: `return await ${TOOL};` } },
				{ tool: "read", args: { path: "/tmp/there-is-no-such-file" } },
			]),
			callAnswer("codemode", { code: `await ${TOOL}; throw new Error("the shop is down");` }),
			"The shop is down.",
		]);
		assert.equal((await ran(true)).how, "done");
		assert.deepEqual(await answers(), ["The shop is down."]);
	});

	it("answers a person who wrote to it meanwhile", async () => {
		await begin([callAnswer("bash", { command: "sleep 2" }), NOTHING, "Hello you."]);
		const run = ran(true);
		await asServer(async (ctx) => {
			const control = await ctx.get(SessionControl, { session: sessionOf(chosen) });
			const working = () => control.answer({ entries: 1 }, ctx).then(({ state }) => state === "working");
			while (!(await working())) await new Promise((resolve) => setTimeout(resolve, 50));
			const author = { kind: "plugin", plugin: automationsPlugin.name, name: "Test" } as const;
			await control.send({ text: "Hello?", author, requestId: "hello", whenBusy: "steer" }, ctx);
		});
		await run;
		assert.deepEqual(await answers(), ["Hello you."]);
	});

	/** Several take their turns in it, all due at once; how each went. */
	const together = (names: readonly string[]) =>
		asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const store = await ctx.get(Store, {});
			const by = { kind: "person", person: owner.person } as const;
			const input = { prompt: "Look.", when: { kind: "daily", time: "09:00" }, zone: "UTC" } as const;
			const all: AutomationId[] = [];
			for (const name of names) {
				const made = { workspace: chosen, name, input, by };
				const { thing } = await makeThing(things, AutomationKind, made, ctx);
				all.push(thing);
				const at = Date.now();
				await store.take({ thing, id: `${thing}:${at}`, at, byHand: true }, ctx);
				const read = async () => (await store.rows.one.page({ thing }, 1, ctx)).items[0]?.now;
				// The next one is sent after it, while it is at work.
				while (!(await read())?.running?.sent) await new Promise((resolve) => setTimeout(resolve, 20));
			}
			return Promise.all(
				all.map(async (thing) => {
					for (;;) {
						const last = (await store.rows.one.page({ thing }, 1, ctx)).items[0]?.now.last;
						if (last) return last.how;
						await new Promise((resolve) => setTimeout(resolve, 50));
					}
				}),
			);
		});

	it("tells how each went of two that are due together, also of the same name", async () => {
		await begin([callAnswer("bash", { command: "sleep 2" }), "The shop is up.", ""]);
		assert.deepEqual(await together(["Shop", "Shop"]), ["done", "failed"]);
	});

	it("tells one that failed from the next one that answered", async () => {
		await begin([callAnswer("bash", { command: "sleep 2" }), "", "The shop is up."]);
		assert.deepEqual(await together(["Night", "Shop"]), ["failed", "done"]);
	});

	it("shows a quiet one that failed", async () => {
		await begin([""]);
		const { how, why } = await ran(true);
		assert.equal(how, "failed");
		assert.notEqual(why, "");
	});
});

describe("which turns may end without an answer", () => {
	const quiet = { thing: "t", id: "t:1" };
	const run = (data: object, plugin: string = automationsPlugin.name) => ({
		kind: SaidEntry.kind,
		data: { harness: "drawn", author: { kind: "plugin", plugin, name: "Errors" }, drawn: data },
	});
	it("those that only quiet runs asked for", () => {
		assert.deepEqual(quietOnes([run({ prompt: "Look.", quiet })]), [quiet]);
		assert.deepEqual(quietOnes([run({ quiet }), run({ quiet: { ...quiet, id: "t:2" } })])?.length, 2);
	});
	it("no others", () => {
		assert.equal(quietOnes([]), undefined);
		assert.equal(quietOnes([run({ prompt: "Look." })]), undefined, "one that isn't quiet");
		assert.equal(quietOnes([run({ quiet }), { kind: "pi.user" }]), undefined, "someone wrote");
		assert.equal(quietOnes([run({ quiet }, "someone.else")]), undefined);
	});
});

it("tells the agent of a quiet one how to end it, and no other", () => {
	const run = { at: 0, due: null, late: false };
	assert.ok(told("Errors", "Look.", "UTC", run, true).includes(TOOL));
	assert.ok(!told("Errors", "Look.", "UTC", run).includes("nothing_new"));
});

describe("a store of before", () => {
	const one: StoredV1 = {
		prompt: "Look.",
		when: { kind: "every", minutes: 60 },
		zone: "UTC",
		limit: 24,
		on: true,
		due: 5,
		running: { id: "a", at: 1, due: 1, late: false, session: null, sent: 2 },
		last: null,
		day: "",
		count: 1,
	};
	const thing = ids.thing("a", AutomationKind);
	const old = <S extends typeof StoredV1 | typeof StoredV2>(schema: S) =>
		automationsPlugin.local("store", {
			version: 1,
			params: {},
			members: { put: method(obj({ thing: AutomationId, now: schema })) },
		});
	/** What this plugin reads in the store that `facet` and `put` left. */
	const kept = async (facet: Facet<PiRoamPrincipal>, put: (host: Host<PiRoamPrincipal>) => Promise<unknown>) => {
		const folder = await mkdtemp(join(tmpdir(), "automations-"));
		try {
			const path = join(folder, "store.db");
			await on(path, facet, async (host) => void (await put(host)));
			let now: Stored | undefined;
			const today = defineFacet((host) => serveStore(host));
			await on(path, today, async (host) => {
				now = (await (await host.get(Store, {}, context)).rows.one.page({ thing }, 1, context)).items[0]?.now;
			});
			return now;
		} finally {
			await rm(folder, { recursive: true, force: true });
		}
	};
	it("is kept from version 1, none of them quiet", async () => {
		const First = old(StoredV1);
		const facet = defineFacet((host) => {
			host.serve(First, (_params, self) => {
				const rows = self.table(RowsV1);
				const put = ({ thing, now }: { thing: AutomationId; now: StoredV1 }, ctx: Ctx<PiRoamPrincipal>) =>
					self.tx(async (tx) => {
						tx.put(rows, { thing, wakes: 0, now });
						return null;
					}, ctx);
				return { put };
			});
		});
		const now = await kept(facet, async (host) =>
			(await host.get(First, {}, context)).put({ thing, now: one }, context),
		);
		assert.deepEqual(now, {
			...one,
			quiet: false,
			running: { ...one.running, nothing: null },
			nothings: [],
			failures: [],
		});
	});
	it("is kept from version 2, quiet or not", async () => {
		const Second = old(StoredV2);
		const facet = defineFacet((host) => {
			host.serve(Second, (_params, self) => {
				const rows = self.table(RowsV2);
				const put = ({ thing, now }: { thing: AutomationId; now: StoredV2 }, ctx: Ctx<PiRoamPrincipal>) =>
					self.tx(async (tx) => {
						tx.put(rows, { thing, wakes: 0, now });
						return null;
					}, ctx);
				return { put };
			});
		});
		const quiet = { ...one, quiet: true, running: { ...one.running, nothing: true } } as StoredV2;
		const now = await kept(facet, async (host) =>
			(await host.get(Second, {}, context)).put({ thing, now: quiet }, context),
		);
		assert.deepEqual(now, { ...quiet, running: { ...one.running, nothing: null }, nothings: [], failures: [] });
	});
});

async function on(path: string, facet: Facet<PiRoamPrincipal>, work: (host: Host<PiRoamPrincipal>) => Promise<void>) {
	const store = await openStore(sqliteBackend(await openNodeSqliteDatabase(path)), context);
	const host = createHost<PiRoamPrincipal>({
		address: Server(),
		principal: { kind: "server" },
		principalKey: callerKey,
		store,
		onError: (error) => assert.fail(error.kind),
	});
	try {
		await host.load([{ name: automationsPlugin.name, facet }], context);
		await work(host);
	} finally {
		await host.close(context);
		await store.close(context);
	}
}
