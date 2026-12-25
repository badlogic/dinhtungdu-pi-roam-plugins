// What makes a list go: begins what can be begun, and moves a task on when its session says how it went. One step after
// another in each list. Server code of this plugin only: it checks no caller, and acts as the server.
import {
	BACKGROUND_CONTEXT,
	type Context,
	type Ctx,
	type FacetHost,
	int,
	invalid,
	method,
	nullable,
	obj,
	type PiRoamPrincipal,
	reportError,
	SessionId,
	sessionOf,
	str,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { Finished, type Task, TasksId } from "./contract.ts";
import { messages } from "./messages.ts";
import { projectPlugin } from "./plugin.ts";
import { changed, isAtRest, moved, startable, taskOf } from "./rules.ts";
import { begun, conflicted, NUDGE, needed, planned, rested } from "./said.ts";
import { WorkStore } from "./store.ts";
import { type Stored, TasksValue } from "./stored.ts";
import { Worktrees } from "./worktrees.ts";

const At = { workspace: WorkspaceId };

export const Crew = projectPlugin.local("crew", {
	version: 1,
	params: { list: TasksId },
	members: {
		/** Begins what can be begun. `ended`: the step behind it, after which the lead may hear that all is at rest. */
		go: method(obj({ ...At, ended: nullable(str()) })),
		answer: method(obj({ ...At, task: int(), text: str() })),
		land: method(obj({ ...At, task: int() }), Finished),
		plan: method(obj({ ...At, wish: str() }), WorkspaceId),
		finish: method(obj({ ...At, task: int(), session: SessionId, note: str() }), Finished),
		need: method(obj({ ...At, task: int(), session: SessionId, question: str() })),
		resumed: method(obj({ task: int(), session: SessionId })),
		ended: method(obj({ ...At, task: int(), session: SessionId, run: str(), failed: nullable(str()) })),
	},
});

/** Has the list go on behind the caller's answer, for as long as it takes: whoever asked may be gone by then. */
export function goOn(
	{ host }: Pick<ServerRuntime, "host">,
	list: TasksId,
	workspace: WorkspaceId,
	ended: string | null = null,
): void {
	void host
		.root(
			async (ctx) => void (await (await ctx.get(Crew, { list })).go({ workspace, ended }, ctx)),
			BACKGROUND_CONTEXT,
		)
		.catch((error: unknown) => reportError("project: going on", error));
}

export function serveCrew(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Crew, ({ list }, self) => {
		const stored = TasksValue.at(self, list);
		const runtime = self.registry(ServerRuntime);
		const things = self.get(Things, {});
		const worktrees = self.get(Worktrees, {});
		const store = self.get(WorkStore, {});
		let last: Promise<unknown> = Promise.resolve();
		const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
			const turn = last.then(run);
			last = turn.catch(() => undefined);
			return turn;
		};
		const asServer = <T>(run: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>, context: Context) =>
			runtime.value.host.root(run, context);
		const now = () => stored.value.value;
		const update = (change: (value: Stored) => Stored, ctx: Ctx<PiRoamPrincipal>) => stored.update(change, ctx);
		/** The task, while `session` is the one doing it. */
		const mine = (id: number, session: SessionId): Task | undefined =>
			now().tasks.find((task) => task.id === id && task.session === session);

		const nameOf = async (ctx: Ctx<PiRoamPrincipal>) => (await things.nameOf({ thing: list }, ctx)) ?? "Tasks";
		const tell = (session: WorkspaceId, text: string, id: string, context: Context) =>
			asServer(
				async (ctx) =>
					(await ctx.get(SessionControl, { session: sessionOf(session) })).send(
						{
							text,
							author: { kind: "plugin", plugin: projectPlugin.name, name: "Tasks" },
							requestId: id,
							whenBusy: "followUp",
						},
						ctx,
					),
				context,
			);
		const tellLead = async (text: string, id: string, ctx: Ctx<PiRoamPrincipal>) => {
			const { lead } = now();
			if (lead === null) return;
			const [state] = await things.archivedOf({ workspaces: [lead] }, ctx);
			if (state?.archived !== false) return;
			await tell(lead, text, id, ctx).catch((error: unknown) => reportError("project: telling the lead", error));
		};

		/** Makes a session where the list's sessions belong: beside the list's own when it lives in one. */
		const makeSession = async (workspace: WorkspaceId, name: string, ctx: Ctx<PiRoamPrincipal>) => {
			const place = await asServer(async (server) => {
				const { kind, parent } = (await server.get(Workspace, { workspace })).info.value;
				return kind === SessionWorkspace.name && parent !== null ? parent : workspace;
			}, ctx);
			const { model } = await asServer((server) => nearestDefaults(place, server), ctx);
			if (model === null) throw invalid("args", "project: no model", { message: messages.message("noModel") });
			const { workspace: made } = await asServer(
				(server) =>
					makeWorkspace(
						things,
						SessionWorkspace,
						{ workspace: place, name, input: {}, by: { kind: "plugin", plugin: projectPlugin.name } },
						server,
					),
				ctx,
			);
			return made;
		};

		const begin = async (task: Task, workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
			const session = await makeSession(workspace, task.title, ctx);
			// Known before anything of it runs: what it says finds its task, and a crash here begins no second one.
			await store.put({ session: sessionOf(session), list, workspace, task: task.id }, ctx);
			await update(
				(value) => ({
					...value,
					tasks: changed(value.tasks, task.id, { state: "working", session, note: "", at: Date.now() }),
				}),
				ctx,
			);
			const { made: copy } = await worktrees.begin({ session: sessionOf(session) }, ctx);
			const text = begun(task, { list: await nameOf(ctx), copy, lands: now().settings.lands });
			await tell(session, text, `begin:${session}`, ctx);
		};
		const go = async (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
			for (;;) {
				const [task] = startable(now().tasks, now().settings);
				if (task === undefined) return;
				try {
					await begin(task, workspace, ctx);
				} catch (error) {
					reportError(`project: beginning task ${task.id}`, error);
					const why = error instanceof Error ? error.message : String(error);
					await update(
						(value) => ({
							...value,
							tasks: moved(value.tasks, task.id, "needs", `It couldn't be begun: ${why}`, Date.now()),
						}),
						ctx,
					);
				}
			}
		};
		/** After a step: what it lets begin, and a word to the lead when nothing goes on by itself. */
		const after = async (workspace: WorkspaceId, id: string, ctx: Ctx<PiRoamPrincipal>) => {
			await go(workspace, ctx);
			const { tasks, settings } = now();
			if (isAtRest(tasks, settings)) await tellLead(rested(tasks), `rest:${id}`, ctx);
		};
		const landing = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<Finished> => {
			const landed = await worktrees.land({ session }, ctx);
			if (landed.kind === "conflict") return { kind: "conflict", files: [...landed.files] };
			return landed.kind === "nothing" ? { kind: "kept" } : { kind: "landed", commits: landed.commits };
		};

		return {
			go: ({ workspace, ended }, ctx) =>
				inTurn(async () => {
					if (ended === null) await go(workspace, ctx);
					else await after(workspace, ended, ctx);
					return null;
				}),
			answer: ({ task: id, text }, ctx) =>
				inTurn(async () => {
					const { session } = taskOf(now().tasks, id);
					if (session === null) throw invalid("args", "project", { message: messages.message("notWaiting") });
					await tell(session, text, `answer:${crypto.randomUUID()}`, ctx);
					await update((value) => ({ ...value, tasks: moved(value.tasks, id, "working", "", Date.now()) }), ctx);
					return null;
				}),
			land: ({ workspace, task: id }, ctx) =>
				inTurn(async () => {
					const { session, note } = taskOf(now().tasks, id);
					if (session === null) throw invalid("args", "project", { message: messages.message("notWaiting") });
					const landed = await landing(sessionOf(session), ctx);
					if (landed.kind === "conflict") {
						await tell(session, conflicted(landed.files), `conflict:${crypto.randomUUID()}`, ctx);
						await update(
							(value) => ({ ...value, tasks: moved(value.tasks, id, "working", "", Date.now()) }),
							ctx,
						);
						return landed;
					}
					await update((value) => ({ ...value, tasks: moved(value.tasks, id, "done", note, Date.now()) }), ctx);
					await after(workspace, `${id}:${Date.now()}`, ctx);
					return landed;
				}),
			plan: async ({ workspace, wish }, ctx) => {
				const [line = ""] = wish.trim().split("\n");
				const session = await makeSession(workspace, line.slice(0, 80), ctx);
				await update((value) => ({ ...value, lead: session }), ctx);
				await tell(session, planned(wish.trim(), list), `plan:${session}`, ctx);
				return session;
			},
			finish: ({ workspace, task: id, session, note }, ctx) =>
				inTurn(async () => {
					if (mine(id, session) === undefined) return { kind: "kept" };
					const { lands } = now().settings;
					const landed: Finished = lands ? await landing(session, ctx) : { kind: "kept" };
					if (landed.kind === "conflict") return landed;
					const state = lands ? "done" : "review";
					await update((value) => ({ ...value, tasks: moved(value.tasks, id, state, note, Date.now()) }), ctx);
					// The answer goes first: its session's turn ends while the next ones begin.
					goOn(runtime.value, list, workspace, `${id}:${session}`);
					return landed;
				}),
			need: ({ task: id, session, question }, ctx) =>
				inTurn(async () => {
					if (mine(id, session) === undefined) return null;
					await update(
						(value) => ({ ...value, tasks: moved(value.tasks, id, "needs", question, Date.now()) }),
						ctx,
					);
					await tellLead(needed(taskOf(now().tasks, id)), `need:${session}:${Date.now()}`, ctx);
					return null;
				}),
			resumed: ({ task: id, session }, ctx) =>
				inTurn(async () => {
					if (mine(id, session)?.state === "needs")
						await update(
							(value) => ({ ...value, tasks: moved(value.tasks, id, "working", "", Date.now()) }),
							ctx,
						);
					return null;
				}),
			ended: ({ workspace, task: id, session, run, failed }, ctx) =>
				inTurn(async () => {
					if (mine(id, session)?.state !== "working") return null;
					if (failed === null && !now().nudged.includes(session)) {
						await update((value) => ({ ...value, nudged: [...value.nudged, session].slice(-300) }), ctx);
						await tell(session, NUDGE, `nudge:${run}`, ctx);
						return null;
					}
					const why = failed === null ? "It stopped without saying how it went. Look into its session." : failed;
					await update((value) => ({ ...value, tasks: moved(value.tasks, id, "needs", why, Date.now()) }), ctx);
					await tellLead(needed(taskOf(now().tasks, id)), `ended:${run}`, ctx);
					await go(workspace, ctx);
					return null;
				}),
		};
	});
}
