// The pictures of what a piece changed on screen: which of them the chat shows, how long they are kept, and where they
// may lie. Values in, values out; the worker makes them small (`proof.worker.ts`), the page draws them (`pictures.tsx`).
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Picture, Shown, Task } from "./contract.ts";

/** How long the files are kept (ms): long enough to look back, and nothing piles up. */
export const KEPT_FOR = 28 * 24 * 60 * 60_000;
export const isOver = (at: number, now: number): boolean => now - at >= KEPT_FOR;

/** The most that stand side by side in the chat, a before counted as one. */
export const SIDE_BY_SIDE = 3;

/** Where the files lie in a place's own folder of a machine's uploads. */
export const SHELF = "pieces";

/** Whether `path` is a file of ours on `place`'s shelf: nothing else is taken from a session, or cleared away later. */
export function isShelved(path: string, place: WorkspaceId): boolean {
	const parts = path.split(/[/\\]/);
	const name = parts.at(-1) ?? "";
	return (
		parts.at(-2) === SHELF && parts.at(-3) === place && !parts.includes("..") && /^[0-9a-f-]+\.[a-z0-9]+$/.test(name)
	);
}

export const filesOf = ({ now, before, video }: Pick<Picture, "now" | "before" | "video">): string[] =>
	[now.path, before?.path ?? "", video].filter((path) => path !== "");

/** A picture as it was kept before its size was: a file, and the one of before it (`""`: none). */
export type PictureV8 = { readonly machine: string; readonly path: string; readonly before: string };
export function fromV8({ machine, path, before }: PictureV8, at: number): Picture {
	const shot = (file: string) => ({ path: file, width: 0, height: 0 });
	return {
		machine,
		place: placeOf(path),
		at,
		now: shot(path),
		before: before === "" ? null : shot(before),
		video: "",
	};
}
export const toV8 = ({ machine, now, before }: Picture): PictureV8 => ({
	machine,
	path: now.path,
	before: before?.path ?? "",
});

/**
 * What the chat shows of the pieces `ids`, or of the one with the newest pictures: something of each first, then what was
 * before, then more of them, and never more than stand side by side.
 */
export function toShow(tasks: readonly Task[], ids: readonly number[] | undefined, now: number): Shown[] {
	const seen = tasks
		.map(({ id, title, pictures }) => ({ id, title, pictures: pictures.filter(({ at }) => !isOver(at, now)) }))
		.filter(({ pictures }) => pictures.length > 0);
	const newest = (one: (typeof seen)[number]) => Math.max(...one.pictures.map(({ at }) => at));
	const pieces =
		ids === undefined
			? seen.sort((a, b) => newest(b) - newest(a)).slice(0, 1)
			: ids.flatMap((id) => seen.find((one) => one.id === id) ?? []);
	const first = pieces.slice(0, SIDE_BY_SIDE);
	let room = SIDE_BY_SIDE - first.length;
	const whole = (task: number, title: string, picture: Picture): Shown => {
		const both = picture.before !== null && room > 0;
		if (both) room -= 1;
		return { task, title, picture: both ? picture : { ...picture, before: null } };
	};
	const shown = first.map(({ id, title, pictures }) => ({
		of: id,
		all: [whole(id, title, pictures[0] as Picture)],
		title,
		more: pictures.slice(1),
	}));
	for (const one of shown)
		for (const picture of one.more) {
			if (room === 0) break;
			room -= 1;
			one.all.push(whole(one.of, one.title, picture));
		}
	return shown.flatMap(({ all }) => all);
}

/** What a call that showed pictures keeps for its card, which Pi holds to so many characters of JSON. */
const CARD_MOST = 1_000;
type Packed = {
	/** Machine and folder, said once for all that are there. */
	readonly on: readonly (readonly [machine: string, folder: string])[];
	readonly shown: readonly (readonly [
		on: number,
		task: number,
		title: string,
		at: number,
		now: readonly [string, number, number],
		before: readonly [string, number, number] | null,
		video: string,
	])[];
};

const cut = (path: string) => /^(.*)[/\\]([^/\\]*)$/.exec(path)?.slice(1) ?? ["", path];

export function packed(all: readonly Shown[]): Packed {
	const on: [string, string][] = [];
	const shown = all.map(({ task, title, picture: { machine, at, now, before, video } }) => {
		const [folder] = cut(now.path) as [string];
		let nth = on.findIndex((one) => one[0] === machine && one[1] === folder);
		if (nth === -1) nth = on.push([machine, folder]) - 1;
		const short = ({ path, width, height }: Picture["now"]) => [cut(path)[1] as string, width, height] as const;
		const name = title.length > 40 ? `${title.slice(0, 39)}…` : title;
		return [nth, task, name, at, short(now), before && short(before), cut(video)[1] as string] as const;
	});
	const card = { on, shown };
	return shown.length > 1 && JSON.stringify(card).length > CARD_MOST ? packed(all.slice(0, -1)) : card;
}

export function unpacked(card: unknown): Shown[] {
	const { on, shown } = (card ?? { on: [], shown: [] }) as Packed;
	return shown.map(([nth, task, title, at, now, before, video]) => {
		const [machine, folder] = on[nth] ?? ["", ""];
		const by = folder.includes("/") ? "/" : "\\";
		const shot = ([name, width, height]: typeof now) => ({ path: `${folder}${by}${name}`, width, height });
		return {
			task,
			title,
			picture: {
				machine,
				place: placeOf(`${folder}/${now[0]}`),
				at,
				now: shot(now),
				before: before && shot(before),
				video: video === "" ? "" : `${folder}${by}${video}`,
			},
		};
	});
}

/** Whose uploads a file lies in: its folder says so. */
function placeOf(path: string): WorkspaceId {
	return (path.split(/[/\\]/).at(-3) ?? "") as WorkspaceId;
}
