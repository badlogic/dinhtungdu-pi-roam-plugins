// A session that works in a folder and whose agent answers by a script, for the tests.
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ids, type PagePerson, type TestServer, testModelProvider, within } from "@earendil-works/pi-roam/v1/testing";

export const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export function sessionIn(
	t: TestServer,
	owner: PagePerson,
	folder: string,
	name: string,
	script: Parameters<typeof testModelProvider>[1]["script"],
): Promise<SessionId> {
	return t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const provider = await testModelProvider(t, { workspace: pi, by: owner, name, script }, context);
		const machines = await ctx.get(ThingsList, { workspace: pi, kind: ThisDevice.name, from: "" });
		const { rows } = await until(machines.list, (now) => now.rows.length > 0, within("this device", ctx));
		const location = { machine: rows[0]?.thing as string as MachineId, folder: folder as FolderPath };
		const { workspace } = await makeWorkspace(
			things,
			SessionWorkspace,
			{
				workspace: pi,
				name,
				input: {
					location: { kind: "folder", location },
					model: { provider, model: ids.model("faux-1"), thinking: "off" },
				},
				by: { kind: "person", person: owner.person },
			},
			ctx,
		);
		return sessionOf(workspace);
	}, context);
}
