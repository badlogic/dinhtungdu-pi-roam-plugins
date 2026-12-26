// How a project's work stands, for whoever asks: a sign of life of each piece at work, all of it at once, one of them closely,
// and the machines they run on. It changes nothing of the work.
import {
	type Ctx,
	type PiRoamPrincipal,
	type Reference,
	type Static,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { checksOf } from "./checks.ts";
import { AWAY, type Desk } from "./desk.ts";
import { machineLine } from "./load.ts";
import type { Machines } from "./machine.ts";
import { sessionIn } from "./places.ts";
import { proofSays } from "./points.ts";
import { dollars, long, pieceSays, type Sign, usualOf } from "./report.ts";
import { made, touched, uncommitted } from "./repository.ts";
import { taskOf, workedOn } from "./rules.ts";
import { whole } from "./said.ts";
import type { Picture, Task } from "./shapes.ts";
import type { Seeing } from "./sight.ts";
import { machineOf, reached, spotOf } from "./where.ts";
import type { PiecesNow, Seen } from "./work.ts";

type Server = Ctx<PiRoamPrincipal>;

/** How many done are read at once, but for those since the person was last here. */
const DONE_READ = 10;

export function readingOf(
	{ now, asServer, runtime, things, worktrees, keep, isLive, seeing, spot }: Desk,
	{
		machines,
		leftIn,
		looked,
	}: {
		readonly machines: Reference<typeof Machines>;
		/** What is left in a finished `session` that stays for it, `undefined`: nothing. */
		readonly leftIn: (session: string) => string | undefined;
		/** The conversation has these pictures to look at. */
		readonly looked: (pictures: readonly Picture[], ctx: Server) => Promise<void>;
	},
) {
	/** The last sign of life of each piece at work, by its number. */
	const signs = new Map<number, Sign>();
	/** Looks at every piece at work, and notes its last sign of life. */
	const lookAll = async (ctx: Ctx<PiRoamPrincipal>, closely = false): Promise<Map<number, Seeing>> => {
		const all = new Map<number, Seeing>();
		await Promise.all(
			now().tasks.map(async ({ id, state, session, request, trouble }) => {
				if (session === null || (state !== "working" && request === "" && trouble !== "talks")) return;
				const how = await seeing(session, ctx);
				if (how === undefined) return;
				all.set(id, how);
				let sign: Sign = { at: how.at, what: how.doing };
				// The files are asked where its conversation has been quiet, or someone wants to know.
				if (closely || Date.now() - how.at > 5 * 60_000) {
					const at = await spot(session, ctx);
					const files = at === undefined ? [] : await uncommitted(at, ctx).catch(() => []);
					const last = at === undefined ? 0 : await touched(at, files, ctx).catch(() => 0);
					sign = {
						at: Math.max(how.at, last),
						what: how.doing,
						files: `${files.length === 0 ? "nothing" : files.length === 1 ? "1 file" : `${files.length} files`} uncommitted`,
					};
				}
				signs.set(id, sign);
			}),
		);
		return all;
	};
	/** How everything open stands, a line each, for a wake-up. */
	const standsNow = async (workspace: WorkspaceId, at: number, ctx: Ctx<PiRoamPrincipal>): Promise<string[]> => {
		const { tasks, later } = now();
		const { usual, slower } = usualOf(tasks);
		const open = tasks.filter(({ state }) => state !== "done" && state !== "stopped");
		return [
			...open.map(
				(task) =>
					`- ${task.id}. ${task.title}: ${pieceSays(task, { all: tasks, sign: signs.get(task.id), usual, now: at })}`,
			),
			...later.map(
				({ after, text }) => `- Once ${after.join(" and ")} ${after.length === 1 ? "is" : "are"} done: ${text}`,
			),
			...tasks.flatMap(({ id, title, session, state }) =>
				state === "done" && leftIn(session ?? "") !== undefined
					? [`- ${id}. ${title}: done, not archived: ${leftIn(session ?? "")}`]
					: [],
			),
			...(await machineLines(workspace, ctx)).map((one) => `- ${one}`),
			...(slower ? ["- The last pieces took much longer than those before."] : []),
		];
	};
	/** Every machine that pieces work on or would, a line each. */
	const machineLines = async (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<string[]> => {
		const at = new Map<string, { here: number; from: WorkspaceId }>();
		const next = await asServer((server) => machineOf(workspace, server), ctx).catch(() => null);
		if (next !== null) at.set(next, { here: 0, from: workspace });
		for (const { state, session } of now().tasks) {
			if (state !== "working" || session === null) continue;
			const spot = await asServer((server) => spotOf(session, server), ctx).catch(() => null);
			if (spot === null) continue;
			at.set(spot.machine, {
				from: session,
				...at.get(spot.machine),
				here: (at.get(spot.machine)?.here ?? 0) + 1,
			});
		}
		return Promise.all(
			[...at].map(async ([machine, { here, from }]) => {
				const { name, reading, pace } = await asServer(
					(server) => machines.look({ workspace: from, machine: machine as MachineId }, server),
					ctx,
				);
				return machineLine(name, reading ?? undefined, pace, { here });
			}),
		);
	};
	/** The project's own folder, where nothing is changed from here. */
	const project = (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
		asServer(async (server) => {
			const { location } = await nearestDefaults(workspace, server);
			if (location?.kind !== "folder") return undefined;
			const { machine, folder } = location.location;
			const host = await reached({ things, keep: keep.value }, workspace, machine, server);
			return host === undefined ? undefined : { env: host.env, folder };
		}, ctx).catch(() => undefined);

	const read = async (workspace: WorkspaceId, ctx: Server): Promise<Static<typeof PiecesNow>> => {
		const all = await lookAll(ctx);
		const { tasks, settings, watch, later, conversation } = now();
		const at = Date.now();
		const { usual, slower } = usualOf(tasks);
		const since = (at - watch.here > AWAY ? watch.here : watch.before) || at - 24 * 60 * 60_000;
		const costOf = ({ id, cost }: Task) => all.get(id)?.cost ?? cost;
		const done = tasks.filter(({ state }) => state === "done").sort((a, b) => b.at - a.at);
		const lately = done.filter((task, nth) => nth < DONE_READ || task.at >= since);
		const rows = [...tasks.filter(({ state }) => state !== "done"), ...lately];
		const news = rows.filter((task) => task.at >= since && task.state !== "waiting" && task.state !== "proposed");
		return {
			settings: { lands: settings.lands, asks: settings.asks, archives: settings.archives },
			tasks: rows.map((task) => ({
				id: task.id,
				title: task.title,
				state: task.state,
				session: task.session,
				says: pieceSays(task, { all: tasks, sign: signs.get(task.id), usual, now: at }),
				note: task.note.slice(0, 600),
				options: task.options,
				after: task.after,
				wait: task.wait,
				at: task.at,
				minutes: Math.round(workedOn(task, at) / 60_000),
				cost: cents(costOf(task)),
			})),
			more: done.length - lately.length,
			machines: await machineLines(workspace, ctx),
			usual: usual === 0 ? "" : `${long(usual)}${slower ? ", the last ones much longer" : ""}`,
			wake: watch.next === 0 ? null : { at: watch.next, why: watch.why },
			later,
			since: {
				at: since,
				lines: news.map(
					(task) =>
						`${task.id}. ${task.title}: ${pieceSays(task, { all: tasks, usual: 0, now: at })}${task.note === "" ? "" : `. ${task.note.slice(0, 300)}`} (${dollars(costOf(task))})`,
				),
			},
			cost: {
				pieces: cents(tasks.reduce((sum, task) => sum + costOf(task), 0)),
				here: cents((await seeing(conversation, ctx))?.cost ?? 0),
			},
		};
	};
	const look = async (
		workspace: WorkspaceId,
		{ id, session: asked }: { readonly id: number | null; readonly session: WorkspaceId | null },
		ctx: Server,
	): Promise<Seen> => {
		const { tasks } = now();
		const task = id === null ? tasks.find(({ session }) => session !== null && session === asked) : taskOf(tasks, id);
		const session = task?.session ?? asked;
		if (task === undefined && session !== null)
			await asServer((server) => sessionIn(workspace, session, server), ctx);
		const live = session !== null && (await isLive(session, ctx));
		const how = live ? await seeing(session, ctx) : undefined;
		const at = live ? await spot(session, ctx) : undefined;
		const there = at !== undefined && (await at.env.exists(at.folder, ctx).then((one) => one.ok && one.value));
		// Its copy is cleared away with it: what landed is in the project's own folder.
		const home = there ? at : await project(workspace, ctx);
		const { ahead } = there
			? await worktrees.standing({ session: sessionOf(session as WorkspaceId) }, ctx).catch(() => ({ ahead: 0 }))
			: { ahead: 0 };
		const work =
			home === undefined
				? { commits: [], files: [] }
				: await made(home, task?.landed ?? [], ahead, ctx).catch(() => ({ commits: [], files: [] }));
		if (task !== undefined && how !== undefined) signs.set(task.id, { at: how.at, what: how.doing });
		await looked(task?.pictures ?? [], ctx);
		return {
			session,
			says:
				task !== undefined
					? pieceSays(task, {
							all: tasks,
							sign: signs.get(task.id),
							usual: usualOf(tasks).usual,
							now: Date.now(),
						})
					: how === undefined
						? "in the Archive, or it can't say"
						: how.working
							? `at work: ${how.doing}`
							: "at nothing now",
			brief: task === undefined ? "" : whole(task),
			answer: how?.answer ?? task?.note ?? "",
			at: how?.at ?? task?.at ?? 0,
			...work,
			uncommitted: there ? await uncommitted(at, ctx).catch(() => []) : [],
			checks: live ? await asServer((server) => checksOf(session, runtime.value, server).catch(() => ""), ctx) : "",
			cost: cents(how?.cost ?? task?.cost ?? 0),
			points: task?.points ?? [],
			proof: task === undefined ? "" : proofSays(task),
			pictures: task?.pictures ?? [],
		};
	};
	return { signs, lookAll, standsNow, read, look };
}

const cents = (amount: number) => Math.round(amount * 100) / 100;
