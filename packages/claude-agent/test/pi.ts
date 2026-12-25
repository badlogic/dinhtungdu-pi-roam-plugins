// A session in a Pi under test that answers with this provider, and what a person does with it.
import { mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	sessionOf,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN, SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ids, owner, type PagePerson, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { ClaudeProvider } from "../contract.ts";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));
export type Server = Ctx<PiRoamPrincipal>;

export const make = (server: TestServer, by: PagePerson, workspace?: WorkspaceId) =>
	server.host.root(async (ctx: Server) => {
		const things = await ctx.get(Things, {});
		const at = workspace ?? (await things.pi({}, ctx));
		const who = { kind: "person", person: by.person } as const;
		return (await makeThing(things, ClaudeProvider, { workspace: at, name: "Claude", input: {}, by: who }, ctx))
			.thing;
	}, context);

/** A session of `by`'s in Pi, or in `project`, that answers with this provider. */
export const session = (server: TestServer, by: PagePerson, provider: string, project: WorkspaceId) =>
	server.host.root(async (ctx: Server) => {
		const things = await ctx.get(Things, {});
		const model = { provider, model: ids.model("claude-haiku-4-5"), thinking: "low" };
		const made = {
			workspace: project,
			name: "Work",
			input: { model } as never,
			by: { kind: "person", person: by.person } as const,
		};
		return (await makeWorkspace(things, SessionWorkspace, made, ctx)).workspace;
	}, context);

const controlOf =
	(server: TestServer, session: WorkspaceId) =>
	<T>(run: (held: never, ctx: Server) => Promise<T>) =>
		server.host.root(
			async (ctx: Server) => run((await ctx.get(SessionControl, { session: sessionOf(session) })) as never, ctx),
			context,
		);

export const say = async (server: TestServer, by: PagePerson, session: WorkspaceId, words: string) => {
	const control = controlOf(server, session);
	const author = { kind: "person", person: by.person, name: "Ann" } as const;
	// biome-ignore lint/suspicious/noExplicitAny: Pi's own remote, held by its contract.
	await control((held: any, ctx) => held.send({ text: words, author, requestId: crypto.randomUUID() }, ctx));
	return rest(server, session);
};

/** Waits until `session` has nothing more to do; what it answered last. */
export const rest = async (server: TestServer, session: WorkspaceId) => {
	const control = controlOf(server, session);
	for (let tries = 0; tries < 1500; tries++) {
		// biome-ignore lint/suspicious/noExplicitAny: as above.
		const now: any = await control((held: any, ctx) => held.answer({}, ctx));
		if (now.state === "idle") return now;
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
	throw new Error("it never came to rest");
};

/** What a person presses in the session: Stop, or `/compact`. */
export const press = async (server: TestServer, by: PagePerson, session: WorkspaceId, what: "stop" | "configure") =>
	(await server.client(by, context)).root(async (ctx: Server) => {
		const held = await ctx.get(AgentConversation, { session: sessionOf(session), conversation: ROOT_MAIN });
		if (what === "stop") await withTicks(held, "stop")?.abort(ctx);
		else await withTicks(held, "configure")?.compact({}, ctx);
	}, context);

/** A Pi with a project in a folder of its own, a list and a picture in it, and a session there. */
export async function shop(png: string) {
	const folder = await realpath(await mkdtemp(join(tmpdir(), "claude-agent-shop-")));
	await writeFile(join(folder, "cart.txt"), "one apple\n");
	await writeFile(join(folder, "dot.png"), Buffer.from(png, "base64"));
	const server = await testServer({ plugins: [ROOT] }, context);
	const by = await owner(server, context);
	const provider = await make(server, by);
	const project = await server.host.root(async (ctx: Server) => {
		const things = await ctx.get(Things, {});
		const who = { kind: "person", person: by.person } as const;
		const made = { workspace: await things.pi({}, ctx), name: "shop", input: { folder } as never, by: who };
		return (await makeWorkspace(things, Project, made, ctx)).workspace;
	}, context);
	return { folder, server, by, work: await session(server, by, provider, project) };
}
