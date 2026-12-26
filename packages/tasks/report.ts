// How the work stands, said in lines: for the conversation as it reads it and with each of its wake-ups, by one set of
// words. And when a conversation that set no wake-up is woken all the same. Values in, values out.

import { workedOn } from "./rules.ts";
import { CALM, type Task } from "./shapes.ts";

const MINUTE = 60_000;

/** `12m`, `1h 5m`. */
export function long(ms: number): string {
	const minutes = Math.max(0, Math.round(ms / MINUTE));
	return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export const dollars = (amount: number): string => `$${amount.toFixed(2)}`;

const middle = (all: readonly number[]): number => all.toSorted((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0;

/** How long the pieces done lately took, and whether the last few took much longer than those before; `0`: none yet. */
export function usualOf(tasks: readonly Task[]): { readonly usual: number; readonly slower: boolean } {
	const took = tasks
		.filter(({ state, worked }) => state === "done" && worked > 0)
		.sort((a, b) => a.at - b.at)
		.slice(-20)
		.map(({ worked }) => worked);
	const before = took.slice(0, -3);
	return { usual: middle(took), slower: before.length >= 4 && middle(took.slice(-3)) > 1.6 * middle(before) };
}

/** The last thing that showed a piece is being worked on: when, and what it was. */
export type Sign = { readonly at: number; readonly what: string; readonly files?: string };

/** One piece as it stands at `now`. */
export function pieceSays(
	task: Task,
	{
		all,
		sign,
		usual,
		now,
	}: { readonly all: readonly Task[]; readonly sign?: Sign | undefined; readonly usual: number; readonly now: number },
): string {
	const { state, after, wait, trouble } = task;
	const since = `${long(now - task.at)} ago`;
	switch (state) {
		case "working": {
			const worked = workedOn(task, now);
			const against = usual > 0 ? ` (pieces here usually take ${long(usual)})` : "";
			const last =
				sign === undefined
					? ""
					: `; last sign of life ${long(now - sign.at)} ago${sign.what === "" ? "" : `: ${sign.what}`}${sign.files === undefined ? "" : `; ${sign.files}`}`;
			// Its session is at nothing then, and rightly.
			if (task.proof === "trying")
				return `working for ${long(worked)}${against}; says it is done, and another agent tries it in the running app, or waits for its turn to`;
			return `working for ${long(worked)}${against}${last}`;
		}
		case "waiting": {
			const before = all.filter(({ id, state }) => after.includes(id) && state !== "done").map(({ id }) => id);
			if (before.length > 0)
				return `waits for ${before.join(" and ")}${wait === "" ? "" : `, and then: ${reason(wait)}`}`;
			return wait === ""
				? "begins as soon as the machine lets it"
				: `held back for ${long(now - task.at)}: ${reason(wait)}`;
		}
		case "proposed":
			return "waits for the person's yes";
		case "needs":
			return `${trouble === "failed" ? "stopped by a failure" : trouble === "talks" ? "talks with the person in its session, and has answered them" : trouble === "asks" ? "its session asks for something through Pi's own request, which the person sees here" : "has a question for the person"}, ${since}`;
		case "review":
			return `finished ${since}, not on the main branch yet`;
		case "stopped":
			return `stopped ${since}`;
		case "done":
			return `done ${since}, took ${long(task.worked)}`;
	}
}
const reason = (wait: string) => (wait === CALM ? "until the machine is calm" : wait);

/** No sign of life for this long, and this many times the usual (but this long at least), are worth a look (ms). */
const SILENT = 20 * MINUTE;
const FAR = 3;
const FAR_MIN = 60 * MINUTE;
/** How long a piece is held back before that is, with nothing else set to look at it (ms). */
const HELD = 60 * MINUTE;
/** The most wake-ups in an hour that the conversation didn't set itself. */
const NETS = 2;

/** Why a conversation that set no wake-up should look, a line each; `sign` as in `pieceSays`. */
export function worthALook(
	tasks: readonly Task[],
	signs: ReadonlyMap<number, Sign>,
	now: number,
): readonly { readonly task: number; readonly why: string }[] {
	const { usual } = usualOf(tasks);
	return tasks.flatMap((task) => {
		const { id, state, title, wait, at } = task;
		if (state === "waiting")
			return wait !== "" && now - at > HELD ? [{ task: id, why: `"${title}" is still held back` }] : [];
		if (state !== "working") return [];
		const silent = now - Math.max(at, signs.get(id)?.at ?? 0);
		if (silent > SILENT && task.proof !== "trying") return [{ task: id, why: `"${title}" shows no sign of life` }];
		const far = Math.max(FAR_MIN, FAR * usual);
		return workedOn(task, now) > far ? [{ task: id, why: `"${title}" takes far longer than usual` }] : [];
	});
}

/** Whether to wake it for `why` now: not again for the same, and not often. `woken`: when it was before. */
export function netDue(
	why: ReturnType<typeof worthALook>,
	{ last, woken, now }: { readonly last: string; readonly woken: readonly number[]; readonly now: number },
): string | undefined {
	const mark = why.map(({ task, why }) => `${task}:${why}`).join("|");
	if (mark === "" || mark === last) return undefined;
	return woken.filter((at) => now - at < 60 * MINUTE).length < NETS ? mark : undefined;
}

/** How late a wake-up may come without a word of it (ms). */
export const LATE = 2 * MINUTE;
