// Where the project's sessions work, and the way to that machine: its files and commands. Server code; it checks no
// caller, and what it is asked about is a session of the project or the project itself.
import {
	type Context,
	type Ctx,
	idOf,
	type PiRoamPrincipal,
	type Reference,
	ThingsList,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { ExecutionEnv, Things } from "@earendil-works/pi-roam/v1/server";
import { type MachineHost, type MachineKeep, reachMachine } from "@earendil-works/pi-roam/v1/server/environments";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";

type Server = Ctx<PiRoamPrincipal>;
export type Agent = Reference<typeof AgentKind.contract>;
export type Spot = { readonly machine: MachineId; readonly folder: string };

/** What `run` reads or does with the session's agent. */
export async function withAgent<T>(
	session: WorkspaceId,
	run: (agent: Agent, ctx: Server) => Promise<T>,
	ctx: Server,
): Promise<T> {
	const listed = await (await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" })).list.watch(
		ctx,
	);
	const row = listed.value.rows[0];
	await listed.stop();
	const thing = row === undefined ? undefined : idOf(AgentKind, row);
	if (thing === undefined) throw new Error(`tasks: ${session} has no agent`);
	return run(await ctx.get(AgentKind.contract, { workspace: session, thing }), ctx);
}

/** Where the session's main conversation works; `null`: nowhere. */
export const spotOf = (session: WorkspaceId, ctx: Server): Promise<Spot | null> =>
	withAgent(
		session,
		async (agent, at) => {
			const settings = await agent.settings.watch(at);
			const own = settings.value.rows.find((row) => row.conversation === agent.main.value)?.location;
			await settings.stop();
			return own === undefined ? agent.location.value : own;
		},
		ctx,
	);

/** The machine new sessions of the project work on, `null` where nothing says which. */
export async function machineOf(project: WorkspaceId, ctx: Server): Promise<MachineId | null> {
	const { location } = await nearestDefaults(project, ctx);
	if (location === null) return null;
	return location.kind === "folder" ? location.location.machine : location.machine;
}

/** The machine as `workspace` reaches it; `undefined` where it can't, or it takes no commands of ours. */
export async function reached(
	{ things, keep }: { readonly things: Reference<typeof Things>; readonly keep: MachineKeep },
	workspace: WorkspaceId,
	machine: MachineId,
	ctx: Context,
): Promise<MachineHost | undefined> {
	const host = await reachMachine(things, keep, workspace, machine, ctx);
	return host === undefined || host.platform === "windows" ? undefined : host;
}

export type Out = { readonly code: number; readonly out: string; readonly err: string };
const ENV = { GIT_TERMINAL_PROMPT: "0", GIT_EDITOR: "true", GIT_PAGER: "cat", LC_ALL: "C" };

/** Runs a program, `timeout` seconds at most, as Pi counts them, on the machine to its end and answers what it wrote; no shell but one it names. */
export async function run(
	on: ExecutionEnv,
	argv: readonly string[],
	{ cwd, timeout = 30 }: { readonly cwd: string; readonly timeout?: number },
	ctx: Context,
): Promise<Out> {
	let [out, err] = ["", ""];
	const done = await on.exec(
		argv,
		{
			cwd,
			timeout,
			env: ENV,
			onOutput: (text, _context, { stream }) => {
				if (stream === "stderr") err += text;
				else out += text;
			},
		},
		ctx,
	);
	if (!done.ok) throw new Error(done.error.message);
	return { code: done.value.exitCode, out, err };
}

/** Chooses what the session's agent runs on; what is left out stays as it is. */
export const setModel = (
	session: WorkspaceId,
	{ model, thinking }: { readonly model?: { provider: string; model: string }; readonly thinking?: string },
	ctx: Server,
): Promise<void> =>
	withAgent(
		session,
		async (agent, at) => {
			const main = agent.main.value;
			const settings = await agent.settings.watch(at);
			const now = settings.value.rows.find((row) => row.conversation === main)?.model ?? agent.model.value;
			await settings.stop();
			const next = { thinking: "off", ...now, ...model, ...(thinking === undefined ? {} : { thinking }) };
			if (!("provider" in next)) throw new Error("tasks: no model to change");
			await withTicks(agent, "configure")?.setModel(
				{ ...(main === null ? {} : { conversation: main }), model: next as never },
				at,
			);
		},
		ctx,
	);
