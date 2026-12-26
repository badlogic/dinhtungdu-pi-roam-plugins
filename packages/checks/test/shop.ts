// A repository to check, and a session that works in it, for the tests.
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ids, type PagePerson, type TestServer, testModelProvider, within } from "@earendil-works/pi-roam/v1/testing";

export const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** `npm test` passes once `total.txt` says 3. */
const TEST =
	'if [ "$(cat total.txt)" = 3 ]; then echo "the total is right"; else echo "expected 3, got $(cat total.txt)"; exit 1; fi\n';

export async function shop() {
	const top = await realpath(await mkdtemp(join(tmpdir(), "checks-pi-")));
	const root = join(top, "shop");
	const git = async (...args: string[]) => (await promisify(execFile)("git", ["-C", root, ...args])).stdout.trim();
	await mkdir(root);
	await git("init", "-q", "-b", "main");
	await git("config", "user.name", "Ann");
	await git("config", "user.email", "ann@example.com");
	await writeFile(join(root, "test.sh"), TEST);
	await writeFile(join(root, "total.txt"), "2\n");
	await writeFile(
		join(root, "package.json"),
		JSON.stringify({ name: "shop", scripts: { check: "test -f total.txt", test: "sh test.sh", dev: "vite" } }),
	);
	await git("add", ".");
	await git("commit", "-qm", "The shop");
	return {
		root,
		git,
		write: (text: string) => writeFile(join(root, "total.txt"), text),
		gone: () => rm(top, { recursive: true, force: true }),
	};
}

/** A session in `folder` whose agent answers by `script`. */
export function sessionIn(
	t: TestServer,
	owner: PagePerson,
	folder: string,
	script: Parameters<typeof testModelProvider>[1]["script"],
	name = "Cart",
	/** Another model provider that answers by a script, instead of Pi's. */
	kind?: Parameters<typeof makeThing>[1],
): Promise<SessionId> {
	return t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const by = { kind: "person", person: owner.person } as const;
		const provider =
			kind === undefined
				? await testModelProvider(t, { workspace: pi, by: owner, script }, context)
				: (await makeThing(things, kind, { workspace: pi, name: "Voices", input: { script } as never, by }, ctx))
						.thing;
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
					model: { provider: provider as never, model: ids.model("faux-1"), thinking: "off" },
				},
				by: { kind: "person", person: owner.person },
			},
			ctx,
		);
		return sessionOf(workspace);
	}, context);
}
