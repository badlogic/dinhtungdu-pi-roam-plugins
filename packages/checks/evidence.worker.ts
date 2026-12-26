// What an agent saw at each step, taken from the files it names: pictures and films onto the shelf (`shots.ts`), and what a
// program printed as text. On the prover's worker, on the machine it works on.
import { arr, bool, type Context, obj, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import { type Seen, STEPS_MAX, type Step } from "./contract.ts";
import { masked, READ_KEPT } from "./points.ts";
import { endOf } from "./rules.ts";
import { type On, type Taker, take } from "./shots.ts";

const File = str({ min: 1, max: 2_000 });
const Words = str({ min: 1, max: 600 });
const SAW = {
	saw: Words,
	held: bool(),
	picture: opt(File),
	film: opt(File),
	read: opt(File),
};
export const GivenSteps = arr(obj({ did: Words, ...SAW, before: opt(obj(SAW)) }), { max: STEPS_MAX });
type GivenStep = Static<typeof GivenSteps>[number];
type GivenSeen = NonNullable<GivenStep["before"]>;

/** What is read of a printed text at all (bytes). */
const TEXT_READ = 5_000_000;

/** All of them as they are kept, or, with none of it kept, what is `wrong` with their files. */
export async function gathered(
	steps: readonly GivenStep[],
	on: On,
	context: Context,
): Promise<{ readonly steps: Step[]; readonly wrong: readonly string[] }> {
	const wrong: string[] = [];
	const printed = async (path: string): Promise<string> => {
		const info = await on.env.fileInfo(path, context);
		const text =
			info.ok && info.value.kind === "file" && info.value.size <= TEXT_READ
				? await on.env.readTextFile(path, context)
				: undefined;
		if (text?.ok !== true) wrong.push(`${path}: there is no such text`);
		else if (text.value.trim() === "") wrong.push(`${path}: it is empty`);
		else return endOf(masked(text.value), READ_KEPT);
		return "";
	};
	const seen = async ({ saw, held, picture, film, read }: GivenSeen, taker: Taker): Promise<Seen> => {
		if (film !== undefined && picture === undefined) wrong.push(`${film}: give a still of it as \`picture\` too`);
		return {
			saw,
			held,
			picture: (picture === undefined ? undefined : await taker.picture(picture)) ?? null,
			film: (film === undefined || picture === undefined ? undefined : await taker.film(film)) ?? "",
			read: read === undefined ? "" : await printed(read),
		};
	};
	const done = await take(
		on,
		async (taker) => {
			const kept: Step[] = [];
			for (const { did, before, ...now } of steps)
				kept.push({
					did,
					...(await seen(now, taker)),
					before: before === undefined ? null : await seen(before, taker),
				});
			return kept;
		},
		context,
	);
	return { steps: "taken" in done ? done.taken : [], wrong: [...done.wrong, ...wrong] };
}
