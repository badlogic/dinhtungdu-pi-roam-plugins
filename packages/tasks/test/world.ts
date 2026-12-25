// A Pi with projects in real repositories, for the tests of what a project's conversation does: every agent is a model
// that makes the calls a test hands it, by its real tools, and writes down what came of them.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
	sessionOf,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN, SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { type Task, type TaskState, type TasksId, TasksKind } from "../contract.ts";
import { Crew } from "../crew.ts";
import { tasksPlugin } from "../plugin.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export type Server = Ctx<PiRoamPrincipal>;
// biome-ignore lint/suspicious/noExplicitAny: whatever a tool answered, read back from JSON.
export type Any = any;
export type Came = { readonly ok?: Any; readonly no?: string };
export type Call = readonly [name: string, args: unknown];
export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export const git = async (cwd: string, ...args: string[]) =>
	(await promisify(execFile)("git", ["-C", cwd, ...args])).stdout.trim();

/** The calls a session's agent makes at a turn: those waiting under its name, each a tool of the work's or any other. */
export const stepIn = (top: string) =>
	callAnswer("codemode", {
		code: `
			const { name } = await tools.pi__sessions__session__config({});
			const file = "${top}/do/" + encodeURIComponent(name) + ".json";
			const given = (await tools.bash({ command: "cat '" + file + "' 2>/dev/null && rm '" + file + "'" })).output ?? "";
			if (!given.trim().startsWith("{")) return "nothing";
			const { id, calls } = JSON.parse(given);
			const came = [];
			for (const [tool, args] of calls)
				try { came.push({ ok: await tools[tool === "bash" || tool.includes("__") ? tool : "tung__tasks__list__" + tool](args) }); }
				catch (error) { came.push({ no: String(error) }); }
			await tools.write({ path: "${top}/came/" + id + ".json", content: JSON.stringify(came) });`,
	});

export const repository = async (folder: string) => {
	await mkdir(folder, { recursive: true });
	await git(folder, "init", "-q", "-b", "main");
	await git(folder, "config", "user.name", "Ann");
	await git(folder, "config", "user.email", "ann@example.com");
	await writeFile(join(folder, "cart.txt"), "first\n");
	await git(folder, "add", ".");
	await git(folder, "commit", "-qm", "The shop");
};

export type World = Awaited<ReturnType<typeof world>>;
export const pluginsWith = (beside: readonly string[]) => [
	at("../"),
	at("../../worktrees/"),
	...beside.map((name) => (name.startsWith("/") ? name : at(`../../${name}/`))),
	TEST_MODEL_PROVIDER,
];
/** `beside`: other plugins on, by their folders. `given`: a server there is already, and whose it is. */
export async function world(
	beside: readonly string[] = [],
	given?: { readonly server: TestServer; readonly owner: PagePerson },
) {
	const top = await realpath(await mkdtemp(join(tmpdir(), "tasks-world-")));
	await mkdir(join(top, "do"));
	await mkdir(join(top, "came"));
	let t: TestServer = given?.server ?? (await testServer({ plugins: pluginsWith(beside) }, context));
	const owner: PagePerson = given?.owner ?? (await machineOwner(t, context));
	const asServer = <T>(fn: (ctx: Server) => Promise<T>): Promise<T> => t.host.root(fn, context);
	const asOwner = async <T>(fn: (ctx: Server) => Promise<T>): Promise<T> =>
		(await t.client(owner, context)).root(fn, context);
	const by = { kind: "person", person: owner.person } as const;
	const model = async (name: string, script: readonly string[]) =>
		asServer(async (ctx) => {
			const pi = await (await ctx.get(Things, {})).pi({}, ctx);
			const provider = await testModelProvider(t, { workspace: pi, by: owner, name, script }, context);
			return { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		});
	const agents = await model("Agents", Array.from({ length: 60 }, () => [stepIn(top), "Done."]).flat());
	const nameOf = (session: WorkspaceId) =>
		asServer(async (ctx) => (await ctx.get(Workspace, { workspace: session })).info.value.name);
	const control = <T>(session: WorkspaceId, fn: (held: Reference<typeof SessionControl>, ctx: Server) => Promise<T>) =>
		asServer(async (ctx) => fn(await ctx.get(SessionControl, { session: sessionOf(session) }), ctx));
	const idle = async (session: WorkspaceId) => {
		for (let tries = 0; tries < 300; tries++) {
			if ((await control(session, (held, ctx) => held.answer({}, ctx))).state === "idle") return;
			await pause(50);
		}
		throw new Error("it never came to rest");
	};
	/** `person`: whether the person says it, or something else does. */
	const say = (session: WorkspaceId, text: string, person = true) =>
		control(session, (held, ctx) =>
			held.send(
				{
					text,
					author: person
						? { kind: "person", person: owner.person, name: "Ann" }
						: { kind: "plugin", plugin: tasksPlugin.name, name: "Test" },
					requestId: crypto.randomUUID(),
				},
				ctx,
			),
		);
	/** Leaves calls for the session called `name`, made at its next turn; what came of them, once made. */
	const leave = async (name: string, ...calls: readonly Call[]): Promise<() => Promise<Came[]>> => {
		const id = crypto.randomUUID();
		await writeFile(join(top, "do", `${encodeURIComponent(name)}.json`), JSON.stringify({ id, calls }));
		return async () => {
			const file = join(top, "came", `${id}.json`);
			for (let tries = 0; tries < 400 && !existsSync(file); tries++) await pause(50);
			await pause(20);
			const came: Came[] = JSON.parse(await readFile(file, "utf8"));
			if (process.env.TRACE !== undefined) console.log(name, JSON.stringify(calls), "=>", JSON.stringify(came));
			return came;
		};
	};
	const eventually = async <T>(what: string, look: () => Promise<T | undefined | false>): Promise<T> => {
		for (let tries = 0; tries < 300; tries++) {
			const now = await look();
			if (now !== undefined && now !== false) return now;
			await pause(50);
		}
		throw new Error(`it never came: ${what}`);
	};

	/** A project called `name` with its conversation, in a repository of its own. */
	const project = async (name: string, model: unknown = agents) => {
		const folder = join(top, name.toLowerCase());
		await repository(folder);
		const workspace = await asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const input = { folder, model } as never;
			return (await makeWorkspace(things, Project, { workspace: await things.pi({}, ctx), name, input, by }, ctx))
				.workspace;
		});
		const list = await asServer(async (ctx) => {
			const lists = await ctx.get(ThingsList, { workspace, kind: TasksKind.name, from: "" });
			const now = await until(lists.list, ({ rows }) => rows.length > 0, within("the project's work", ctx));
			return now.rows[0]?.thing as TasksId;
		});
		const held = <T>(fn: (held: Any, ctx: Server) => Promise<T>) =>
			asOwner(async (ctx) => fn(await ctx.get(TasksKind.contract, { workspace, thing: list }), ctx));
		const run = <T>(fn: (run: Any, ctx: Server) => Promise<T>) =>
			held((all, ctx) => fn(withTicks(all, "run" as never), ctx));
		const conversation: WorkspaceId = await run((all, ctx) => all.talk({}, ctx));
		const crew = <T>(fn: (crew: Reference<typeof Crew>, ctx: Server) => Promise<T>) =>
			asServer(async (ctx) => fn(await ctx.get(Crew, { list }), ctx));
		const tasks = () => held(async (all) => all.tasks.value as readonly Task[]);
		const piece = (id: number, state: TaskState) =>
			eventually(`piece ${id} ${state}`, async () =>
				(await tasks()).find((one) => one.id === id && one.state === state),
			);
		/** What the conversation's transcript has of one kind of entry of ours. */
		const entries = (kind: string, count: number) =>
			asOwner(async (ctx) => {
				const feed = await ctx.get(AgentConversation, {
					session: sessionOf(conversation),
					conversation: ROOT_MAIN,
				});
				const of = (view: unknown) =>
					((view as { entries?: readonly Any[] } | null)?.entries ?? []).filter(
						(one) => one.kind === `tung.tasks.${kind}`,
					);
				return of(await until(feed.view!, (now) => of(now).length >= count, within(`${count} ${kind}`, ctx))).map(
					(one) => ({
						data: one.data.drawn ?? one.data,
						text: (one.model ?? [])
							.flatMap((message: Any) => message.content)
							.map((part: Any) => part.text ?? "")
							.join("\n") as string,
					}),
				);
			});
		/** The conversation makes `calls`, as the person's words or something else's have it. */
		const asks = async (person: boolean, ...calls: readonly Call[]) => {
			// What it hears of by itself is over first, or it would make the calls then.
			await idle(conversation);
			const came = await leave(name, ...calls);
			await say(conversation, "Do it.", person);
			const all = await came();
			await idle(conversation);
			return all;
		};
		return {
			workspace,
			list,
			folder,
			conversation,
			held,
			run,
			crew,
			tasks,
			piece,
			entries,
			/** By a person's message. */
			lead: (...calls: readonly Call[]) => asks(true, ...calls),
			leadUnasked: (...calls: readonly Call[]) => asks(false, ...calls),
			tick: (after = 0) => crew((held, ctx) => held.tick({ workspace, now: Date.now() + after }, ctx)),
			/** A session a person began in it. */
			own: (called: string, chosen?: unknown) =>
				asServer(async (ctx) => {
					const input = (chosen === undefined ? {} : { model: chosen }) as never;
					const things = await ctx.get(Things, {});
					return (await makeWorkspace(things, SessionWorkspace, { workspace, name: called, input, by }, ctx))
						.workspace;
				}),
		};
	};
	return {
		top,
		owner,
		asServer,
		asOwner,
		model,
		nameOf,
		idle,
		say,
		leave,
		control,
		eventually,
		project,
		server: () => t,
		restart: async () => {
			t = await t.restart(context);
		},
		close: async () => {
			if (given === undefined) await t.close(context);
			await rm(top, { recursive: true, force: true });
		},
	};
}
