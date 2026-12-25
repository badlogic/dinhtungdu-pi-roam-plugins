// Pictures a piece's session names as it finishes, kept beside the project's conversation: its copy of the project is
// cleared away one day, and what the person was shown stays.
import type { Context, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineHost } from "@earendil-works/pi-roam/v1/server/environments";
import type { Picture } from "./contract.ts";

const KINDS = /\.(png|jpe?g|webp|gif)$/i;
const BIGGEST = 20 * 1024 * 1024;

type Given = { readonly path: string; readonly before: string };

/** The pictures kept, and those of `given` that are none, by their names. */
export async function kept(
	given: readonly Given[],
	{
		host,
		machine,
		folder,
		conversation,
		task,
	}: {
		readonly host: MachineHost;
		readonly machine: string;
		readonly folder: string;
		readonly conversation: WorkspaceId;
		readonly task: number;
	},
	ctx: Context,
): Promise<{ readonly pictures: Picture[]; readonly left: string[] }> {
	const { env, uploads } = host;
	const to = `${uploads}/${conversation}/pieces`;
	const left: string[] = [];
	const keep = async (path: string): Promise<string> => {
		if (path === "") return "";
		const from = path.startsWith("/") ? path : `${folder}/${path}`;
		const info = await env.fileInfo(from, ctx);
		const read =
			KINDS.test(from) && info.ok && info.value.kind === "file" && info.value.size <= BIGGEST
				? await env.readBinaryFile(from, ctx)
				: undefined;
		const name = `${task}-${crypto.randomUUID().slice(0, 8)}-${from.slice(from.lastIndexOf("/") + 1)}`;
		if (read?.ok === true && (await env.writeFile(`${to}/${name}`, read.value, ctx)).ok) return `${to}/${name}`;
		left.push(path);
		return "";
	};
	if (given.length > 0) await env.createDir(to, { recursive: true }, ctx);
	const pictures: Picture[] = [];
	for (const { path, before } of given) {
		const now = await keep(path);
		if (now !== "") pictures.push({ machine, path: now, before: await keep(before) });
	}
	return { pictures, left };
}
