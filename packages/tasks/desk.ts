// What every part of a project's crew works with: the project's stored work, one step after another, and its sessions, to be
// looked at, told something and brought back. Server code of this plugin only: it checks no caller, and acts as the server.
import {
	type Context,
	type Ctx,
	type PersonId,
	type PiRoamPrincipal,
	reportError,
	type Self,
	type SessionId,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import type { TasksId } from "./contract.ts";
import { ToldEntry } from "./entries.ts";
import { bringBack } from "./places.ts";
import { tasksPlugin } from "./plugin.ts";
import type { Task } from "./shapes.ts";
import { type Seeing, seen } from "./sight.ts";
import { type Stored, TasksValue, type Watch } from "./stored.ts";
import { reached, spotOf } from "./where.ts";
import { Worktrees } from "./worktrees.ts";

type Entry = { readonly kind: string; readonly data: unknown };
/** The person whose words they are; `null`: the project's own. */
export type Said = { readonly person: PersonId; readonly name: string } | null;

/** Away for this long, a person comes back to the work (ms). */
export const AWAY = 10 * 60_000;

export type Desk = ReturnType<typeof deskOf>;

export function deskOf(self: Self<PiRoamPrincipal>, list: TasksId) {
	const stored = TasksValue.at(self, list);
	const runtime = self.registry(ServerRuntime);
	const things = self.get(Things, {});
	const worktrees = self.get(Worktrees, {});
	const keep = self.registry(MachineConnections);
	let last: Promise<unknown> = Promise.resolve();
	const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
		const turn = last.then(run);
		last = turn.catch(() => undefined);
		return turn;
	};
	const asServer = <T>(run: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>, context: Context) =>
		runtime.value.host.root(run, context);
	const now = () => stored.value.value;
	const update = (change: (tasks: readonly Task[]) => Task[], ctx: Ctx<PiRoamPrincipal>) =>
		stored.update((value: Stored) => ({ ...value, tasks: change(value.tasks) }), ctx);
	const watching = (change: Partial<Watch>, ctx: Ctx<PiRoamPrincipal>) =>
		stored.update((value: Stored) => ({ ...value, watch: { ...value.watch, ...change } }), ctx);
	/** The piece, while `session` is the one doing it. */
	const mine = (id: number, session: SessionId): Task | undefined =>
		now().tasks.find((task) => task.id === id && task.session === session);
	const tell = (
		session: WorkspaceId,
		text: string,
		id: string,
		context: Context,
		{
			entry,
			by = null,
			whenBusy = "followUp",
		}: { readonly entry?: Entry; readonly by?: Said; readonly whenBusy?: "steer" | "followUp" } = {},
	) =>
		asServer(
			async (ctx) =>
				(await ctx.get(SessionControl, { session: sessionOf(session) })).send(
					{
						text,
						author:
							by === null
								? { kind: "plugin", plugin: tasksPlugin.name, name: "Project" }
								: { kind: "person", ...by },
						requestId: id,
						whenBusy,
						// What isn't a person's is for the agent to read: its chat doesn't show it.
						...(entry !== undefined
							? { entry }
							: by === null
								? { entry: { kind: ToldEntry.kind, data: { text: text.slice(0, 4_000) } } }
								: {}),
					},
					ctx,
				),
			context,
		);
	const isLive = async (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
		(await things.archivedOf({ workspaces: [session] }, ctx))[0]?.archived === false;
	/** A finished piece's session is in the Archive after a while: a word to it brings it back. */
	const awake = async (workspace: WorkspaceId, session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
		if (await isLive(session, ctx)) return;
		// One put away before the project kept a register is right in the project, as every piece's is.
		const known = [...now().known, { session, name: "", parent: workspace, at: 0 }];
		await asServer((server) => bringBack(known, session, server), ctx);
	};
	const seeing = async (
		session: WorkspaceId | null,
		ctx: Ctx<PiRoamPrincipal>,
		person = false,
	): Promise<Seeing | undefined> =>
		session === null ? undefined : asServer((server) => seen(session, server, person), ctx);
	/** The folder and the machine `session` works on; `undefined` where they can't be reached. */
	const spot = (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
		asServer(async (server) => {
			const at = await spotOf(session, server);
			if (at === null) return undefined;
			const host = await reached({ things, keep: keep.value }, session, at.machine, server);
			return host === undefined ? undefined : { host, env: host.env, folder: at.folder, machine: at.machine };
		}, ctx).catch((error: unknown) => {
			reportError(`tasks: reaching ${session}`, error);
			return undefined;
		});
	return {
		list,
		/** The project's work as it is kept, and a change of it. */
		now,
		stored,
		update,
		watching,
		/** Runs a step once those before it are over. */
		inTurn,
		asServer,
		runtime,
		things,
		worktrees,
		keep,
		mine,
		tell,
		isLive,
		awake,
		seeing,
		spot,
	};
}
