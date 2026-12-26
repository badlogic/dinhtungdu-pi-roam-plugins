// A project whose sessions, whoever looks at a change and whoever proves it all answer by a script, with `tung.checks` and
// `tung.drive` on: for the tests of what comes of a piece's proof.
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { scriptOf, Voices, voices } from "../../checks/test/world.ts";
import { type Call, git, stepIn, type World } from "./world.ts";

export { COMMAND, FILES, judges, proves } from "../../checks/test/world.ts";

type Part = Parameters<typeof scriptOf>[0][number];

/** The model provider that answers so, as a plugin's folder. */
export const provider = async () => {
	const folder = await voices();
	return { folder, gone: () => rm(folder, { recursive: true, force: true }) };
};

/**
 * A project with `files` on main. Its sessions make the calls left for them, and answer `words`; `parts` is what the others
 * say. `lead`: another model for the conversation, whose pieces are to run on `model` then.
 */
export async function proving(
	w: World,
	name: string,
	files: Readonly<Record<string, string>>,
	parts: readonly Part[],
	{ words = [], lead }: { readonly words?: readonly string[]; readonly lead?: unknown } = {},
) {
	const own = Array.from({ length: 12 }, (_, nth) => [stepIn(w.top), words[nth] ?? "Done."]).flat();
	const model = await w.asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const { thing } = await makeThing(
			things,
			Voices,
			{
				workspace: await things.pi({}, ctx),
				name: `Voices of ${name}`,
				input: { script: [...(scriptOf([{ by: "", says: own }, ...parts]) ?? [])] } as never,
				by: { kind: "person", person: w.owner.person },
			},
			ctx,
		);
		return { provider: thing, model: ids.model("faux-1"), thinking: "off" };
	});
	const project = await w.project(name, lead ?? model);
	for (const [path, text] of Object.entries(files)) await writeFile(join(project.folder, path), text);
	await git(project.folder, "add", ".");
	await git(project.folder, "commit", "-qm", "The app");
	return {
		...project,
		model: { provider: model.provider, model: model.model },
		/** Calls that write `files` and commit them. */
		writes: (files: Readonly<Record<string, string>>): Call[] => [
			...Object.entries(files).map(
				([path, content]): Call => [
					"bash",
					{ command: `cat > '${path}' <<'END_OF_FILE'\n${content}\nEND_OF_FILE` },
				],
			),
			["bash", { command: "git add -A && git commit -qm 'Change it'" }],
		],
		main: (path: string) => git(project.folder, "show", `main:${path}`),
	};
}
