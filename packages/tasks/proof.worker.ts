// Takes the pictures and videos a piece's session made of its work and puts them on their shelf, a folder of the
// machine's uploads (`shots.ts`).
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { filesOf } from "./proof.ts";
import type { Kept } from "./shapes.ts";
import { type On, take, untake } from "./shots.ts";

export type Given = {
	readonly path: string;
	readonly before?: string | undefined;
	readonly video?: string | undefined;
};

/** Answers what is on the shelf now, or, with nothing left there, why something can't be shown. */
export async function shelve(
	given: readonly Given[],
	on: On,
	context: Context,
): Promise<{ readonly pictures: Kept[]; readonly wrong: readonly string[] }> {
	const done = await take(
		on,
		async ({ picture, film }) => {
			const pictures: Kept[] = [];
			for (const { path, before = "", video = "" } of given) {
				const now = await picture(path);
				const was = before === "" ? null : await picture(before);
				const moves = video === "" ? "" : await film(video);
				if (now !== undefined) pictures.push({ now, before: was ?? null, video: moves ?? "" });
			}
			return pictures;
		},
		context,
	);
	return "taken" in done ? { pictures: done.taken, wrong: [] } : { pictures: [], wrong: done.wrong };
}

/** Takes them off the shelf again: the work they show wasn't finished after all. */
export const unshelve = (pictures: readonly Kept[], env: ExecutionEnv, context: Context): Promise<void> =>
	untake(pictures.flatMap(filesOf), env, context);
