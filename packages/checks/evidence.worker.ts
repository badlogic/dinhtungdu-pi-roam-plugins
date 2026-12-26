// What an agent saw at each step, taken from what was written down while the app was used, or from the files it names:
// pictures and films onto the shelf (`shots.ts`), and what a program printed as text. On the prover's worker, on the machine
// it works on.
import { arr, bool, type Context, int, obj, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import { type Seen, STEPS_MAX, type Step } from "./contract.ts";
import type { Run } from "./drive.ts";
import { masked, READ_KEPT } from "./points.ts";
import { endOf } from "./rules.ts";
import { type On, type Taker, take } from "./shots.ts";

const File = str({ min: 1, max: 2_000 });
const Words = str({ min: 1, max: 600 });
const SAW = {
	/** Which step of the run it is, as its record counts them; 0: the app's start, where that failed. */
	n: opt(int({ min: 0 })),
	saw: Words,
	held: bool(),
	picture: opt(File),
	film: opt(File),
	read: opt(File),
};
export const GivenSteps = arr(
	obj({
		did: opt(Words),
		...SAW,
		/** This step was to make the point fail, not only to see it work. */
		against: opt(bool()),
		before: opt(obj(SAW)),
	}),
	{ max: STEPS_MAX },
);
type GivenStep = Static<typeof GivenSteps>[number];
type GivenSeen = NonNullable<GivenStep["before"]>;

/** The runs of the app the steps are from: on the files as they are, and on an earlier commit. */
export type Runs = { readonly run: Run | null; readonly before: Run | null };

/** What is read of a printed text at all (bytes). */
const TEXT_READ = 5_000_000;

/** All of them as they are kept, or, with none of it kept, what is `wrong` with their files. */
export async function gathered(
	steps: readonly GivenStep[],
	{ run, before: earlier }: Runs,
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
	/** What the record of a run has of the step an agent means, over what the agent says of it. */
	const recorded = (step: GivenSeen, of: Run | null): GivenSeen & { readonly did: string; readonly text: string } => {
		const none = { ...step, did: "", text: "" };
		const { n } = step;
		if (of === null) return none;
		if (n === undefined) {
			wrong.push("Say of each step which of the run it is, as `n`");
			return none;
		}
		if (n === 0 && of.steps.length === 0) {
			if (step.held) wrong.push("The app didn't start, so that step didn't hold");
			return { ...none, picture: undefined, film: undefined, did: "Start the app", text: of.why };
		}
		const went = of.steps.find((one) => one.n === n);
		if (went === undefined) {
			wrong.push(`There is no step ${n} in that run: it has ${of.steps.length}`);
			return none;
		}
		if (!went.ok && step.held) wrong.push(`Step ${n} couldn't be done (${went.why}), so it didn't hold`);
		return {
			...step,
			picture: went.picture === "" ? undefined : went.picture,
			film: undefined,
			read: undefined,
			did: `${went.did.slice(0, 1).toUpperCase()}${went.did.slice(1)}`,
			text: [went.why, went.answer, ...went.under].filter((one) => one !== "").join("\n"),
		};
	};
	const seen = async (step: GivenSeen, of: Run | null, taker: Taker, film: string | undefined) => {
		const { did, text, saw, held, picture, read, ...rest } = recorded(step, of);
		const moving = rest.film ?? (picture === undefined ? undefined : film);
		if (moving !== undefined && picture === undefined) wrong.push(`${moving}: give a still of it as \`picture\` too`);
		const kept: Seen = {
			saw,
			held,
			picture: (picture === undefined ? undefined : await taker.picture(picture)) ?? null,
			film: (moving === undefined || picture === undefined ? undefined : await taker.film(moving)) ?? "",
			read: read === undefined ? endOf(masked(text), READ_KEPT) : await printed(read),
		};
		return { did, kept };
	};
	/** The way as it moves goes with its last step. */
	const film = run?.over != null && run.film !== "" ? run.film : undefined;
	const done = await take(
		on,
		async (taker) => {
			const kept: Step[] = [];
			for (const [nth, { did, before, against: _, ...now }] of steps.entries()) {
				const { did: done, kept: own } = await seen(now, run, taker, nth === steps.length - 1 ? film : undefined);
				if (did === undefined && done === "" && run === null)
					wrong.push(`Say what you did at step ${nth + 1}, as \`did\``);
				kept.push({
					did: done === "" ? (did ?? "") : done,
					...own,
					before: before === undefined ? null : (await seen(before, earlier, taker, undefined)).kept,
				});
			}
			return kept;
		},
		context,
	);
	return { steps: "taken" in done ? done.taken : [], wrong: [...done.wrong, ...wrong] };
}
