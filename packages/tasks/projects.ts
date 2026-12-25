// Every project's home: its work is made, and the project opens with it unless someone chose another view.
import {
	type Ctx,
	contribute,
	type FacetHost,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	ThingsList,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { HomeView, type TasksId, TasksKind } from "./contract.ts";
import { Crew } from "./crew.ts";
import { tasksPlugin } from "./plugin.ts";

export function serveProjects(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, tasksPlugin.id("projects"), (self) => {
		const pi = self.get(Workspace, { workspace: PI_WORKSPACE });
		// At the start, and whenever a place is made or goes below Pi.
		self.on(pi.children, (_change, ctx) => below(PI_WORKSPACE, ctx));
	});
}

/** Sees to every project at or below `workspace`. */
async function below(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	const place = await ctx.get(Workspace, { workspace });
	try {
		const children = await place.children.watch(ctx);
		const { rows } = children.value;
		await children.stop();
		for (const row of rows) {
			if (row.kind === SessionWorkspace.name || row.leaf) continue;
			if (row.kind === Project.name) await home(row.workspace, ctx);
			await below(row.workspace, ctx);
		}
	} finally {
		place.release();
	}
}

/** Gives project `workspace` its work and its home. */
export async function home(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	const listed = await (await ctx.get(ThingsList, { workspace, kind: TasksKind.name, from: "" })).list.watch(ctx);
	const { rows } = listed.value;
	await listed.stop();
	const work = rows.find((row) => row.from === null);
	// What a stop of the server cut off goes on.
	if (work !== undefined) await (await ctx.get(Crew, { list: work.thing as TasksId })).go({ workspace }, ctx);
	else
		await makeThing(
			await ctx.get(Things, {}),
			TasksKind,
			{ workspace, name: "Work", input: {}, by: { kind: "plugin", plugin: tasksPlugin.name } },
			ctx,
		);
	const place = await ctx.get(Workspace, { workspace });
	try {
		if (place.info.value.opensWith === null)
			await withTicks(place, "rename")?.setOpensWith({ opensWith: { kind: "view", view: HomeView } }, ctx);
	} finally {
		place.release();
	}
}
