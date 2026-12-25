// A Pi whose sessions' agents make the bash calls a test hands them, by Pi's own tool, and what came of them.
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	sessionOf,
	ThingsList,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN, SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
// biome-ignore lint/suspicious/noExplicitAny: a conversation as it is stored.
type Any = any;

/** The processes with `word` in their line, but for those that look for it. */
export async function running(word: string): Promise<string[]> {
	const { stdout } = await promisify(execFile)("ps", ["-Awwo", "pid=,args="], { maxBuffer: 50_000_000 });
	return stdout.split("\n").filter((line) => line.includes(word));
}

export async function world(folder: string) {
	const t = await testServer({ plugins: [at("../"), TEST_MODEL_PROVIDER] }, context);
	const owner = await machineOwner(t, context);
	const by = { kind: "person", person: owner.person } as const;
	const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> => t.host.root(fn, context);
	const control = <T>(session: WorkspaceId, fn: (held: Any, ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
		asServer(async (ctx) => fn(await ctx.get(SessionControl, { session: sessionOf(session) }), ctx));
	const say = (session: WorkspaceId, text: string) =>
		control(session, (held, ctx) =>
			held.send(
				{
					text,
					author: { kind: "person", person: owner.person, name: "Ann" },
					requestId: crypto.randomUUID(),
					whenBusy: "steer",
				},
				ctx,
			),
		);
	/** Everything in the session's conversation, as text. */
	const all = (session: WorkspaceId): Promise<string> =>
		asServer(async (ctx) => {
			const held = await ctx.get(AgentConversation, { session: sessionOf(session), conversation: ROOT_MAIN });
			const page = (await (held as Any).entries({ limit: 100 }, ctx)) as Any;
			return JSON.stringify(page);
		});
	return {
		say,
		all,
		/** A session whose agent makes these calls, one a turn, once it is told to. */
		session: async (name: string, calls: readonly (readonly [tool: string, args: unknown])[]) => {
			const session = await asServer(async (ctx) => {
				const things = await ctx.get(Things, {});
				const pi = await things.pi({}, ctx);
				const script: string[] = [
					...calls.map(([tool, args]) => callAnswer(tool, args as never)),
					"Done.",
					"Heard.",
				];
				const provider = await testModelProvider(t, { workspace: pi, by: owner, name, script }, context);
				const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
				const machines = await ctx.get(ThingsList, { workspace: pi, kind: ThisDevice.name, from: "" });
				const { rows } = await until(machines.list, (now) => now.rows.length > 0, within("this device", ctx));
				const machine = rows[0]?.thing;
				const input = { model, location: { kind: "folder", location: { machine, folder } } } as never;
				return (await makeWorkspace(things, SessionWorkspace, { workspace: pi, name, input, by }, ctx)).workspace;
			});
			await say(session, "Do it.");
			return session;
		},
		idle: async (session: WorkspaceId, within: number) => {
			const from = Date.now();
			while (Date.now() - from < within) {
				if (((await control(session, (held, ctx) => held.answer({}, ctx))) as Any).state === "idle")
					return Date.now() - from;
				await pause(100);
			}
			throw new Error(`not at rest after ${within} ms: ${(await all(session)).slice(-3_000)}`);
		},
		stop: (session: WorkspaceId) => control(session, (held, ctx) => held.stop({}, ctx)),
		close: () => t.close(context),
	};
}
