// The pictures and videos kept of what a project's pieces changed: put on their shelf, looked at by the conversation before the
// person sees them, and cleared away once they are old. The rules are in `proof.ts`.
import {
	type Ctx,
	type PiRoamPrincipal,
	reportError,
	type SessionId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { Desk } from "./desk.ts";
import { filesOf, isOver as isPast, isShelved, SHELF, toShow } from "./proof.ts";
import { RuleError } from "./rules.ts";
import type { Kept, Picture, Shown } from "./shapes.ts";
import { onShelf, type Stored } from "./stored.ts";
import { reached } from "./where.ts";

type Server = Ctx<PiRoamPrincipal>;

export function shelfOf({ now, stored, asServer, things, keep, spot }: Desk) {
	/** When what is too old was last cleared away. */
	let swept = 0;
	/** Where what `session` shows is kept: the conversation's uploads, else its own. */
	const placeOf = (session: SessionId): WorkspaceId => now().conversation ?? (session as string as WorkspaceId);
	/** Keeps what `session` on `machine` shows of its work; what lies elsewhere is left out. */
	const put = async (given: readonly Kept[], session: SessionId, machine: string, ctx: Server): Promise<Picture[]> => {
		const place = placeOf(session);
		const pictures = given
			.filter((one) => filesOf(one).every((path) => isShelved(path, place)))
			.map((one) => ({ ...one, machine, place, at: Date.now() }));
		if (pictures.length > 0)
			await stored.update((value: Stored) => ({ ...value, shelf: [...value.shelf, ...onShelf(pictures)] }), ctx);
		return pictures;
	};
	/**
	 * Keeps a copy of what whoever tried `session`'s work saw: theirs go in their own time, and with the session. What can't be
	 * copied is left out.
	 */
	const copied = async <T extends { readonly machine: string; readonly picture: Kept }>(
		given: readonly T[],
		session: SessionId,
		ctx: Server,
	): Promise<(T & { readonly picture: Picture })[]> => {
		const at = given.length === 0 ? undefined : await spot(session as string as WorkspaceId, ctx);
		if (at === undefined) return [];
		const { env, host, machine } = at;
		const place = placeOf(session);
		const done: (T & { readonly picture: Picture })[] = [];
		try {
			const folder = await env.joinPath([host.uploads, place, SHELF], ctx);
			if (!folder.ok) throw new Error(folder.error.message);
			await env.createDir(folder.value, { recursive: true }, ctx);
			const copy = async (path: string): Promise<string> => {
				const name = `${crypto.randomUUID().slice(-12)}.${path.split(".").at(-1)}`;
				const to = await env.joinPath([folder.value, name], ctx);
				if (!to.ok) throw new Error(to.error.message);
				const bytes = await env.readBinaryFile(path, ctx);
				if (!bytes.ok) throw new Error(bytes.error.message);
				const written = await env.writeFile(to.value, bytes.value, ctx);
				if (!written.ok) throw new Error(written.error.message);
				return to.value;
			};
			for (const one of given.filter((each) => each.machine === machine)) {
				const { now, before, video } = one.picture;
				const kept = {
					now: { ...now, path: await copy(now.path) },
					before: before === null ? null : { ...before, path: await copy(before.path) },
					video: video === "" ? "" : await copy(video),
				};
				const [picture] = await put([kept], session, machine, ctx);
				if (picture !== undefined) done.push({ ...one, picture });
			}
		} catch (error) {
			reportError(`tasks: keeping what was seen of ${session}`, error);
		}
		return done;
	};
	/** The conversation looks at `pictures`: it may show them from here on. */
	const seenAll = async (pictures: readonly Picture[], ctx: Server): Promise<void> => {
		const looked = new Set(pictures.map((one) => one.now.path));
		if (now().shelf.some(({ path, seen }) => !seen && looked.has(path)))
			await stored.update(
				(value: Stored) => ({
					...value,
					shelf: value.shelf.map((one) => (looked.has(one.path) ? { ...one, seen: true } : one)),
				}),
				ctx,
			);
	};
	/** Clears away the pictures and videos that are too old to be looked at again. */
	const clear = async (workspace: WorkspaceId, at: number, ctx: Ctx<PiRoamPrincipal>) => {
		const old = now().shelf.filter((one) => isPast(one.at, at));
		if (old.length === 0 || at - swept < 60 * 60_000) return;
		swept = at;
		const gone = new Set<string>();
		for (const machine of new Set(old.map((one) => one.machine)))
			await asServer(async (server) => {
				const host = await reached({ things, keep: keep.value }, workspace, machine as MachineId, server);
				// One that can't be reached now is cleared another time.
				if (host === undefined) return;
				for (const { path } of old.filter((one) => one.machine === machine))
					if ((await host.env.remove(path, { force: true }, server)).ok) gone.add(path);
			}, ctx).catch((error: unknown) => reportError(`tasks: clearing old pictures on ${machine}`, error));
		await stored.update(
			(value: Stored) => ({
				...value,
				shelf: value.shelf.filter(({ path }) => !gone.has(path)),
				tasks: value.tasks.map((task) =>
					task.pictures.some((one) => gone.has(one.now.path))
						? { ...task, pictures: task.pictures.filter((one) => !gone.has(one.now.path)) }
						: task,
				),
			}),
			ctx,
		);
	};
	/** What the chat shows of the pieces `ids`, or (`null`) of the newest pictures there are. */
	const show = (ids: readonly number[] | null): Shown[] => {
		const shown = toShow(now().tasks, ids ?? undefined, Date.now());
		if (shown.length === 0)
			throw new RuleError(
				ids === null ? "No piece has pictures to show." : `No pictures of piece ${ids.join(" or ")} are kept.`,
			);
		const seen = new Set(now().shelf.flatMap(({ path, seen }) => (seen ? [path] : [])));
		const unseen = shown.filter(({ picture }) => !seen.has(picture.now.path));
		if (unseen.length > 0)
			throw new RuleError(
				`Look at them yourself first: \`look({ task: ${unseen[0]?.task} })\`, and \`read\` each of its pictures.`,
			);
		return shown;
	};
	return { placeOf, put, copied, seen: seenAll, clear, show };
}
