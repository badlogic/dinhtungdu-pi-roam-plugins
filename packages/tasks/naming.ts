// The name of a project's conversation: the project's own, so that the title bar, Home and the Inbox say which project
// it is, and it goes along when the project gets another. A name a person gave it stays. Server code of this plugin only:
// it checks no caller, and acts as the server.
import {
	type FacetHost,
	method,
	obj,
	type PiRoamPrincipal,
	reportError,
	str,
	Workspace,
	WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { tasksPlugin } from "./plugin.ts";

const NAMED = { conversation: WorkspaceId, name: str() };
/** The name each conversation was given here last. */
const Names = tasksPlugin.table("names", { version: 1, columns: NAMED, key: ["conversation"] });

export const Naming = tasksPlugin.local("naming", {
	version: 1,
	params: {},
	members: {
		/** Has `conversation` carry the name of its project `workspace`, unless a person named it. */
		see: method(obj({ workspace: WorkspaceId, conversation: WorkspaceId })),
	},
});

/** What every conversation was called before it had its project's name. */
const BEFORE = "Conversation";

/** Whether a conversation called `name` is to be called `project` now: `given` is what it was called here last. */
export function goesAlong(name: string, project: string, given: string | undefined): boolean {
	return name !== project && (name === given || name === BEFORE);
}

export function serveNaming(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Naming, (_params, self) => {
		const names = self.table(Names);
		return {
			see: async ({ workspace, conversation }, ctx) => {
				try {
					const place = await ctx.get(Workspace, { workspace });
					const session = await ctx.get(Workspace, { workspace: conversation });
					const project = place.info.value.name;
					const { name } = session.info.value;
					const given = await self.tx(async (tx) => (await tx.get(names, { conversation }))?.name, ctx);
					if (goesAlong(name, project, given)) await withTicks(session, "rename")?.setName({ name: project }, ctx);
					else if (name !== project) return null;
					if (given !== project)
						await self.tx(async (tx) => {
							tx.put(names, { conversation, name: project });
						}, ctx);
				} catch (error) {
					// The work goes on under whatever name.
					reportError("tasks: naming the conversation", error);
				}
				return null;
			},
		};
	});
}
