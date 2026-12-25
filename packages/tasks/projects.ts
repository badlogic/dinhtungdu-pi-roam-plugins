// Every project's home: its work is made, and the project opens with it. That is set once for each project and noted, so
// whatever a person chooses after it stays, Pi's own default too.
import {
	type Ctx,
	contribute,
	eq,
	type FacetHost,
	method,
	obj,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	queries,
	query,
	reportError,
	SelectionList,
	ThingsList,
	Workspace,
	WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, serveSelections, Things } from "@earendil-works/pi-roam/v1/server";
import { HomeView, type TasksId, TasksKind } from "./contract.ts";
import { Crew } from "./crew.ts";
import { tasksPlugin } from "./plugin.ts";

/** Every project of this Pi, however deep it lies. */
const Projects = tasksPlugin.selection("projects", {
	kinds: [Project],
	depth: "below",
	sort: [{ by: "name", dir: "asc" }],
});

const OF = { project: WorkspaceId };
const Rows = tasksPlugin.table("homes", { version: 1, columns: OF, key: ["project"] });
/** The projects whose home was set, or left as it was, already. Server code of this plugin only: it checks no caller. */
const Homes = tasksPlugin.local("homes", {
	version: 1,
	params: {},
	members: { set: queries(obj(OF), { one: obj(OF) }), note: method(obj(OF)) },
});

export function serveProjects(host: FacetHost<PiRoamPrincipal>): void {
	serveSelections(host, [Projects]);
	host.serve(Homes, (_params, self) => {
		const rows = self.table(Rows);
		return {
			set: self.queries(
				rows,
				{ map: ({ project }) => ({ project }) },
				{ one: ({ project }: { project: WorkspaceId }) => query(Rows).where((row) => eq(row.project, project)) },
			),
			note: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, row);
					return null;
				}, ctx),
		};
	});
	contribute(host, tasksPlugin.id("projects"), (self) => {
		const all = self.get(SelectionList, {
			screen: tasksPlugin.id("projects"),
			selection: Projects.name,
			workspace: PI_WORKSPACE,
		});
		/** Those seen to since the start, by the name they had: a row also changes when something happens in its project. */
		const seen = new Map<string, string>();
		// At the start, and whenever a project comes or gets another name, wherever: its conversation goes by it.
		self.on(all.list, async (_change, ctx) => {
			const { rows, moreAfter } = all.list.value;
			for (const { row, name } of rows) {
				if (seen.get(row) === name) continue;
				seen.set(row, name);
				try {
					await home(row as WorkspaceId, ctx);
				} catch (error) {
					// One that can't be seen to keeps no other from its home. The next change of the list tries it again.
					seen.delete(row);
					reportError(`tasks: the home of ${row}`, error);
				}
			}
			if (moreAfter) await all.more(ctx);
		});
	});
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
	const homes = await ctx.get(Homes, {});
	if ((await homes.set.one.page({ project: workspace }, 1, ctx)).items.length > 0) return;
	const place = await ctx.get(Workspace, { workspace });
	try {
		if (place.info.value.opensWith === null)
			await withTicks(place, "rename")?.setOpensWith({ opensWith: { kind: "view", view: HomeView } }, ctx);
		await homes.note({ project: workspace }, ctx);
	} finally {
		place.release();
	}
}
