// The sessions of a project as they come and go: which there are, and those whose piece is done, put in the Archive once nobody
// is at them and nothing is left in them. The rules are in `rules.ts` (`finished`, `tidied`).
import { type Ctx, type PiRoamPrincipal, reportError, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Desk } from "./desk.ts";
import { line, note } from "./manage.ts";
import { type Found, isAtWork, isOpen, liveIn, putAway, sessionIn } from "./places.ts";
import { finished, noted, tidied } from "./rules.ts";
import type { Stored } from "./stored.ts";

type Server = Ctx<PiRoamPrincipal>;

export function finishedOf({ now, stored, asServer, runtime, things, worktrees, update }: Desk) {
	/** Finished sessions that stay, with what is left in them. */
	const left = new Map<string, string>();
	/** Notes which sessions the project has, so that one put in the Archive later is still known. */
	const see = async (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
		const live = await asServer((server) => liveIn(workspace, now().tasks, server), ctx);
		const known = noted(
			now().known,
			live.map(({ session, name, parent, at }) => ({ session, name, parent, at })),
		);
		if (known !== now().known) await stored.update((value: Stored) => ({ ...value, known }), ctx);
		return known;
	};
	/** Lets go of finished pieces' sessions that were deleted for good: nothing leads to one any more. */
	const forget = async (ctx: Server) => {
		const done = now().tasks.flatMap(({ state, session }) => (state === "done" && session !== null ? [session] : []));
		if (done.length === 0) return;
		// Those of no workspace are left out of the answer.
		const there = new Set<string>(
			(await things.archivedOf({ workspaces: done }, ctx)).map(({ workspace }) => workspace),
		);
		const gone = new Set<string | null>(done.filter((session) => !there.has(session)));
		if (gone.size > 0)
			await update(
				(tasks) =>
					tasks.map((task) =>
						task.state === "done" && gone.has(task.session) ? { ...task, session: null } : task,
					),
				ctx,
			);
	};
	/** Whether something is in `session`'s copy that would be left behind with it. */
	const hasWork = (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
		asServer(async (server) => {
			const { dirty, ahead } = await worktrees.standing({ session: sessionOf(session) }, server);
			return dirty > 0 || ahead > 0;
		}, ctx).catch(() => true);
	/** Whether nobody is at `session` and nothing of its work is left in it. */
	const isAlone = (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
		asServer(async (server) => {
			if ((await isAtWork(session, server)) || (await isOpen(session, server))) return false;
			const { dirty, ahead } = await worktrees.standing({ session: sessionOf(session) }, server);
			return dirty === 0 && ahead === 0;
		}, ctx).catch((error: unknown) => {
			reportError(`tasks: looking at ${session}`, error);
			return false;
		});

	const tidy = async (workspace: WorkspaceId, at: number, ctx: Server): Promise<WorkspaceId[]> => {
		await forget(ctx);
		const waiting = finished(now());
		if (waiting.length === 0 && now().away.length === 0) return [];
		const archived = await things.archivedOf({ workspaces: waiting.map(({ session }) => session) }, ctx);
		const live = new Set<string>(archived.filter((one) => !one.archived).map((one) => one.workspace));
		const alone = new Set<string>();
		left.clear();
		for (const { session } of waiting) {
			if (!live.has(session)) continue;
			if (await isAlone(session, ctx)) alone.add(session);
			else if (await hasWork(session, ctx)) left.set(session, "there is work in it that isn't on the main branch");
		}
		const { away, due } = tidied(now(), waiting, { live, alone, now: at });
		const gone: Found[] = [];
		for (const session of due)
			await asServer(async (server) => {
				const found = await sessionIn(workspace, session, server);
				await putAway(found, server);
				gone.push(found);
			}, ctx).catch((error: unknown) => reportError(`tasks: putting ${session} away`, error));
		const went = new Set<string>(gone.map(({ session }) => session));
		const next = away.map((one) =>
			one.put && due.includes(one.session) ? { ...one, put: went.has(one.session) } : one,
		);
		if (JSON.stringify(next) !== JSON.stringify(now().away))
			await stored.update((value: Stored) => ({ ...value, away: next }), ctx);
		note(runtime.value, now().conversation, line("archived", gone, true), `finished:${at}:${gone.length}`);
		return gone.map(({ session }) => session);
	};
	return { see, tidy, leftIn: (session: string) => left.get(session) };
}
