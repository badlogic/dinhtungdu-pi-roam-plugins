// A Pi whose sessions' agents make the bash calls a test hands them, by Pi's own tool, and what came of them.
import { execFile } from "node:child_process";
import { copyFile, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

/** A plugin that has a session's model say nothing (`mute-worker.ts`): Pi takes none that lies in another's folder. */
export async function mute(): Promise<string> {
	const folder = await mkdtemp(join(await realpath(tmpdir()), "limits-mute-"));
	const about = {
		name: "tung.mute",
		version: "0.1.0",
		title: "Mute",
		description: "For tests.",
		requires: ["pi.harness"],
	};
	await writeFile(join(folder, "plugin.json"), JSON.stringify(about));
	await copyFile(at("mute-worker.ts"), join(folder, "worker.ts"));
	return folder;
}

export async function world(folder: string) {
	const silent = await mute();
	const t = await testServer({ plugins: [at("../"), silent, TEST_MODEL_PROVIDER] }, context);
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
			return JSON.stringify(page.items.filter(({ kind }: Any) => kind !== "pi.system"));
		});
	return {
		say,
		all,
		/** A session whose agent makes these calls, one a turn, once it is told to. */
		session: async (
			name: string,
			calls: readonly (string | readonly [tool: string, args: unknown])[],
			words = "Do it.",
		) => {
			const session = await asServer(async (ctx) => {
				const things = await ctx.get(Things, {});
				const pi = await things.pi({}, ctx);
				const script: string[] = [
					...calls.map((one) => (typeof one === "string" ? one : callAnswer(one[0], one[1] as never))),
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
			await say(session, words);
			return session;
		},
		/** Whether its agent is at work, and the newest step of its conversation. */
		sign: async (session: WorkspaceId): Promise<{ readonly state: string; readonly newest: string }> => {
			const { state } = (await control(session, (held, ctx) => held.answer({}, ctx))) as Any;
			const newest = await asServer(async (ctx) => {
				const held = await ctx.get(AgentConversation, { session: sessionOf(session), conversation: ROOT_MAIN });
				const page = (await (held as Any).entries({ limit: 1, order: "descending" }, ctx)) as Any;
				return String(page.items[0]?.id);
			});
			return { state, newest };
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
		/** Waits until its conversation says `what`. */
		until: async (session: WorkspaceId, what: RegExp, within: number) => {
			const from = Date.now();
			while (!what.test(await all(session))) {
				if (Date.now() - from > within)
					throw new Error(`it never said ${what}: ${(await all(session)).slice(-3_000)}`);
				await pause(100);
			}
			return Date.now() - from;
		},
		stop: (session: WorkspaceId) => control(session, (held, ctx) => held.stop({}, ctx)),
		close: async () => {
			await t.close(context);
			await rm(silent, { recursive: true, force: true });
		},
	};
}
