// The settings on the server: each thing's own, which of them counts at a place, and those carried over from the
// tables of the first version. Server code of this plugin only: it checks no caller, and `ctx` is the server's own.
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	contribute,
	type FacetHost,
	idOf,
	method,
	obj,
	type PiRoamPrincipal,
	reportError,
	ThingsList,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeThing, OneThing, ServerRuntime, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { worktreesPlugin } from "./plugin.ts";
import { type Change, FIRST, SETTINGS_NAME, Settings, SettingsKind } from "./settings.ts";
import { TreeStore } from "./store.ts";

const Kept = worktreesPlugin.thingValue(SettingsKind, "settings-state", { version: 1, schema: Settings, empty: FIRST });

/** Those given in `change` over `now`. */
const changed = (now: Settings, { on = now.on, pulls = now.pulls }: Change): Settings => ({ on, pulls });

/** The settings thing that counts at `workspace`, or (`from`) lives there; `undefined`: none. */
async function thingAt(workspace: WorkspaceId, from: "" | "here", ctx: Ctx<PiRoamPrincipal>) {
	const things = await ctx.get(ThingsList, { workspace, kind: SettingsKind.name, from });
	const listed = await things.list.watch(ctx);
	const nearest = listed.value.rows.findLast((row) => !row.hidden);
	await listed.stop();
	const thing = nearest === undefined ? undefined : idOf(SettingsKind, nearest);
	return thing === undefined
		? undefined
		: withTicks(await ctx.get(SettingsKind.contract, { workspace, thing }), "edit");
}

/** The settings that count at `workspace`: the nearest at or above it, as Pi reads its session defaults. */
export async function settingsAt(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<Settings> {
	await (await ctx.get(CarryOver, {})).done({}, ctx);
	return (await thingAt(workspace, "", ctx))?.settings.value ?? FIRST;
}

/** The first version kept a place's choices in two tables of its own. Each becomes the place's thing, once. */
const CarryOver = worktreesPlugin.local("carry-over", {
	version: 1,
	params: {},
	members: { done: method(obj({})) },
});

export function serveSettings(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, SettingsKind, {
		values: [Kept],
		making: async ({ thing, input }, ctx) => {
			await Kept.start(thing, changed(FIRST, input), ctx);
		},
		implement: ({ thing, self }) => {
			const kept = Kept.at(self, thing);
			return {
				settings: () => kept.value,
				change: (change, ctx) => kept.update((now) => changed(now, change), ctx),
			};
		},
	});
	host.serve(CarryOver, (_params, self) => {
		const store = self.get(TreeStore, {});
		const things = self.get(Things, {});
		const runtime = self.registry(ServerRuntime);
		const carry = async (workspace: WorkspaceId, settings: Settings, ctx: Ctx<PiRoamPrincipal>) => {
			const pi = await things.pi({}, ctx);
			if (workspace === pi)
				await until((await ctx.get(OneThing, { kind: SettingsKind.name })).thing, (thing) => thing !== "", ctx);
			const own = await thingAt(workspace, "here", ctx);
			if (own !== undefined) return void (await own.change(settings, ctx));
			const by = { kind: "person", person: await things.owner({}, ctx) } as const;
			await makeThing(things, SettingsKind, { workspace, name: SETTINGS_NAME, input: settings, by }, ctx);
		};
		/** Whether nothing is left to carry over: an archived place's waits until that is restored. */
		const all = async (ctx: Ctx<PiRoamPrincipal>): Promise<boolean> => {
			const on = new Map((await store.places.all.page({}, 500, ctx)).items.map((row) => [row.workspace, row.on]));
			const pulls = new Map(
				(await store.ways.all.page({}, 500, ctx)).items.map((row) => [row.workspace, row.pulls]),
			);
			const workspaces = [...new Set([...on.keys(), ...pulls.keys()])];
			if (workspaces.length === 0) return true;
			const there = new Map(
				(await things.archivedOf({ workspaces }, ctx)).map(({ workspace, archived }) => [workspace, archived]),
			);
			let left = false;
			for (const workspace of workspaces) {
				const settings = { on: on.get(workspace) === true, pulls: pulls.get(workspace) === true };
				try {
					if (there.get(workspace) === false) await carry(workspace, settings, ctx);
				} catch (error) {
					if (!said.has(workspace)) reportError(`worktrees: carrying over the settings of ${workspace}`, error);
					said.add(workspace);
					left = true;
					continue;
				}
				if (there.get(workspace) === true) left = true;
				else await store.forgetPlace({ workspace }, ctx);
			}
			return !left;
		};
		let through = false;
		const said = new Set<WorkspaceId>();
		let last: Promise<unknown> = Promise.resolve();
		return {
			done: async () => {
				if (through) return null;
				const turn = last.then(async () => {
					through ||= await runtime.value.host.root(all, BACKGROUND_CONTEXT);
				});
				last = turn.catch((error: unknown) => reportError("worktrees: carrying over the settings", error));
				await last;
				return null;
			},
		};
	});
	contribute(host, worktreesPlugin.id("carries-over"), (self) => {
		const carryOver = self.get(CarryOver, {});
		self.open(
			async (context) => {
				void carryOver.done({}, context).catch(() => {});
			},
			() => {},
		);
	});
}
