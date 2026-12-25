// Which view a project opens with: its home, set once and never again, so that Pi's own default can be chosen too. A project
// inside another one, made while Pi runs, has its home as well.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { ids, owner as machineOwner, testModelProvider, testServer, within } from "@earendil-works/pi-roam/v1/testing";
import { HomeView, type TasksId, TasksKind } from "../contract.ts";
import { Crew } from "../crew.ts";
import { pause, pluginsWith } from "./world.ts";

const OURS = { kind: "view", view: HomeView } as const;

it("sets a project's home once, wherever it lies, and leaves what was chosen since", async () => {
	const folder = await mkdtemp(join(tmpdir(), "tasks-projects-"));
	let t = await testServer({ plugins: pluginsWith([]) }, context);
	try {
		const who = await machineOwner(t, context);
		const { person } = who;
		const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => t.host.root(fn, context);
		const make = (name: string, above?: WorkspaceId) =>
			asServer(async (ctx) => {
				const things = await ctx.get(Things, {});
				const workspace = above ?? (await things.pi({}, ctx));
				const by = { kind: "person", person } as const;
				return (await makeWorkspace(things, Project, { workspace, name, input: { folder }, by }, ctx)).workspace;
			});
		const opens = (workspace: WorkspaceId, what: string | null) =>
			asServer(async (ctx) => {
				const { info } = await ctx.get(Workspace, { workspace });
				const now = await until(
					info,
					({ opensWith }) => JSON.stringify(opensWith) === what,
					within(`${what} of ${workspace}`, ctx),
				);
				return now.opensWith;
			});
		const choose = (workspace: WorkspaceId, opensWith: typeof OURS | null) =>
			asServer(async (ctx) => {
				const place = await ctx.get(Workspace, { workspace });
				await withTicks(place, "rename")!.setOpensWith({ opensWith }, ctx);
			});
		const shop = await make("Shop");
		assert.deepEqual(await opens(shop, JSON.stringify(OURS)), OURS);
		const cellar = await make("Cellar", shop);
		const shelf = await make("Shelf", cellar);
		await opens(cellar, JSON.stringify(OURS));
		await opens(shelf, JSON.stringify(OURS));

		// Its conversation goes by its name, there too.
		const conversation = await asServer(async (ctx) => {
			const lists = await (
				await ctx.get(ThingsList, { workspace: shelf, kind: TasksKind.name, from: "" })
			).list.watch(ctx);
			const list = lists.value.rows.find(({ from }) => from === null)?.thing as TasksId;
			await lists.stop();
			const provider = await testModelProvider(
				t,
				{ workspace: await (await ctx.get(Things, {})).pi({}, ctx), by: who, script: ["Fine."] },
				context,
			);
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			return (await ctx.get(Crew, { list })).talk({ workspace: shelf, model }, ctx);
		});
		await asServer(async (ctx) => {
			const place = await ctx.get(Workspace, { workspace: shelf });
			await withTicks(place, "rename")!.setName({ name: "Rack" }, ctx);
			const { info } = await ctx.get(Workspace, { workspace: conversation });
			await until(info, ({ name }) => name === "Rack", within("the conversation's new name", ctx));
		});

		// Pi's default, by the person's choice: another project made, and a restart, change nothing of it.
		await choose(shop, null);
		await opens(await make("Bakery"), JSON.stringify(OURS));
		await pause(300);
		assert.equal(await opens(shop, "null"), null);
		t = await t.restart(context);
		await opens(await make("Kiosk"), JSON.stringify(OURS));
		await pause(300);
		assert.equal(await opens(shop, "null"), null);
		await opens(shelf, JSON.stringify(OURS));
	} finally {
		await t.close(context);
		await rm(folder, { recursive: true, force: true });
	}
});
