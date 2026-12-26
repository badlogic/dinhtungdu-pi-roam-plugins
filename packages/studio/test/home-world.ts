// A Pi with something of every app in it, for Home: a project at work and one with a question, a failed automation and one
// that runs today, a topic with reviews due, sessions of every state, a document and a board.
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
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
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { makeThing, makeWorkspace, setRowFacts, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { AutomationKind } from "../../automations/contract.ts";
import { Store } from "../../automations/store.ts";
import { type TasksId, TasksKind } from "../../tasks/contract.ts";
import { Crew } from "../../tasks/crew.ts";
import { type TopicId, TopicKind, TutorSpace } from "../../tutor/contract.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
type Server = Ctx<PiRoamPrincipal>;

/** `beside`: which of the plugins with rows of their own are on. */
export async function homeWorld({
	viewport,
	scheme = "light",
	beside = ["tutor", "automations", "worktrees", "tasks"],
	studio = true,
}: {
	readonly viewport: Viewport;
	readonly scheme?: "light" | "dark";
	readonly beside?: readonly string[];
	readonly studio?: boolean;
}) {
	const top = await realpath(await mkdtemp(join(tmpdir(), "home-world-")));
	const plugins = [
		...(studio ? [process.env.HOME_STUDIO ?? at("../")] : []),
		...beside.map((name) => at(`../../${name}/`)),
		TEST_MODEL_PROVIDER,
	];
	const page = await openPage(
		{ plugins, leaveOut: ["onboarding"], as: owner, viewport, colorScheme: scheme },
		context,
	);
	const { browser, server } = page;
	const asServer = <T>(fn: (ctx: Server) => Promise<T>): Promise<T> => server.host.root(fn, context);
	const by = { kind: "person", person: page.as.person } as const;
	const pi = await asServer(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx));
	const model = async (name: string, script: readonly string[]) =>
		({
			provider: await testModelProvider(server, { workspace: pi, by: page.as, name, script }, context),
			model: ids.model("faux-1"),
			thinking: "off",
		}) as const;
	type Model = Awaited<ReturnType<typeof model>>;
	/** A session, last touched `ago`. */
	const session = (name: string, ago: number, own: Model, workspace: WorkspaceId = pi) =>
		asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const { workspace: made } = await makeWorkspace(
				things,
				SessionWorkspace,
				{ workspace, name, input: { model: own }, by },
				ctx,
			);
			await touched(made, ago);
			return made;
		});
	const touched = (row: WorkspaceId, ago: number) =>
		asServer(async (ctx) =>
			setRowFacts(await ctx.get(Things, {}), SessionWorkspace, { row, touchedAt: (Date.now() - ago) as never }, ctx),
		);
	const say = (to: WorkspaceId, text: string) =>
		asServer(async (ctx) =>
			(await ctx.get(SessionControl, { session: sessionOf(to) })).send(
				{ text, author: { ...by, name: "You" }, requestId: crypto.randomUUID() },
				ctx,
			),
		);
	const project = async (name: string, own: Model, git = false) => {
		const folder = join(top, name);
		await mkdir(folder);
		if (git) {
			await writeFile(join(folder, "cart.txt"), "first\n");
			const run = (...args: string[]) =>
				promisify(execFile)("git", [
					"-C",
					folder,
					"-c",
					"user.name=Ann",
					"-c",
					"user.email=ann@example.com",
					...args,
				]);
			await run("init", "-q", "-b", "main");
			await run("add", ".");
			await run("commit", "-qm", "The shop");
		}
		return asServer(async (ctx) => {
			const input = { folder, model: own } as never;
			return (await makeWorkspace(await ctx.get(Things, {}), Project, { workspace: pi, name, input, by }, ctx))
				.workspace;
		});
	};
	/** The project's work, with its one conversation. */
	const work = async (workspace: WorkspaceId) => {
		const list = await asServer(async (ctx) => {
			const lists = await ctx.get(ThingsList, { workspace, kind: TasksKind.name, from: "" });
			const now = await until(lists.list, ({ rows }) => rows.length > 0, within("the project's work", ctx));
			return now.rows[0]?.thing as TasksId;
		});
		const crew = <T>(fn: (crew: Awaited<ReturnType<typeof crewAt>>, ctx: Server) => Promise<T>) =>
			asServer(async (ctx) => fn(await crewAt(ctx), ctx));
		const crewAt = (ctx: Server) => ctx.get(Crew, { list });
		return { crew, conversation: await crew((held, ctx) => held.talk({ workspace, model: null }, ctx)) };
	};
	const automation = async (name: string, workspace: WorkspaceId, failed: boolean) =>
		asServer(async (ctx) => {
			const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
			const input = { prompt: "Look.", when: { kind: "daily", time: "23:59" }, zone } as const;
			const { thing } = await makeThing(
				await ctx.get(Things, {}),
				AutomationKind,
				{ workspace, name, input, by },
				ctx,
			);
			if (!failed) return thing;
			const store = await ctx.get(Store, {});
			const row = (await store.rows.one.page({ thing }, 1, ctx)).items[0];
			if (row === undefined) throw new Error("no automation");
			const why = "New sessions there have no model. Set one in the project's settings.";
			const last = { at: Date.now() - 2 * HOUR, late: false, session: null, how: "failed", why } as const;
			await store.put({ ...row, now: { ...row.now, last } }, ctx);
			return thing;
		});
	/** A topic whose answers were given `ago`: three days later its reviews are due. */
	const topic = async (name: string, ago: number, space: WorkspaceId) =>
		asServer(async (ctx) => {
			const input = { goal: "" };
			const { thing } = await makeThing(
				await ctx.get(Things, {}),
				TopicKind,
				{ workspace: space, name, input, by },
				ctx,
			);
			const teach = withTicks(
				await ctx.get(TopicKind.contract, { workspace: space, thing: thing as TopicId }),
				"teach",
			);
			if (teach === undefined) throw new Error("no teacher");
			const skills = ["Ownership", "Borrowing", "Lifetimes"];
			await teach.plan({ skills }, ctx);
			const now = Date.now;
			// Its clock is this process's.
			Date.now = () => now() - ago;
			try {
				for (const skill of skills)
					await teach.record(
						{
							...{ skill, purpose: "diagnostic", tests: 3, question: "?", answer: "!", grade: "correct" },
							...{ help: "none", why: "Right." },
						} as never,
						ctx,
					);
				await teach.place(ctx);
			} finally {
				Date.now = now;
			}
			return thing;
		});
	const space = () =>
		asServer(
			async (ctx) =>
				(
					await makeWorkspace(
						await ctx.get(Things, {}),
						TutorSpace,
						{ workspace: pi, name: "Tutor", input: {}, by },
						ctx,
					)
				).workspace,
		);
	const thing = (kind: typeof DocumentKind | typeof BoardKind, name: string, workspace: WorkspaceId) =>
		asServer(async (ctx) => {
			const input = kind === DocumentKind ? { markdown: `# ${name}` } : {};
			return (
				await makeThing(
					await ctx.get(Things, {}),
					kind as typeof DocumentKind,
					{ workspace, name, input, by } as never,
					ctx,
				)
			).thing;
		});
	return {
		...{ page, browser, server, pi, model, session, touched, say, project, work, automation, topic, space, thing },
		shot: async (name: string) => {
			if (process.env.HOME_SHOTS === undefined) return;
			await new Promise((resolve) => setTimeout(resolve, 900));
			await browser.screenshot(join(process.env.HOME_SHOTS, `${name}.png`));
		},
		close: async () => {
			await page.close(context).catch(() => undefined);
			await rm(top, { recursive: true, force: true });
		},
	};
}
export type HomeWorld = Awaited<ReturnType<typeof homeWorld>>;

/** Something of everything. */
export async function much(world: HomeWorld) {
	const { model, session, say, project, work, automation, topic, space, thing, pi, touched } = world;
	const fine = await model("Fine", ["Fine."]);
	const long = await model("Long", [callAnswer("bash", { command: "echo Comparing prices; sleep 600" }), "Done."]);
	const wonders = await model("Wonders", [
		callAnswer("codemode", {
			code: `return await tools.pi__things__workspace__ask({ question: "Which day suits you for the dentist, Tuesday or Thursday?", choices: ["Tuesday", "Thursday"], why: "" });`,
		}),
		"I asked.",
	]);
	const bakery = await project("bakery", long, true);
	const shop = await project("storefront", fine);
	const [baking, selling] = [await work(bakery), await work(shop)];
	const pieces = [{ title: "Order form on the phone", brief: "Make it fit." }];
	await baking.crew((crew, ctx) => crew.split({ workspace: bakery, pieces, ask: false }, ctx));
	const question = "Should the shop keep prices with or without tax?";
	await selling.crew((crew, ctx) =>
		crew.need(
			{
				...{ workspace: shop, task: 0, session: sessionOf(selling.conversation), question, options: ["With tax"] },
				...{ because: "", unanswered: "" },
			},
			ctx,
		),
	);
	const failed = await automation("Weekly report", shop, true);
	const evening = await automation("Evening summary", pi, false).catch(() =>
		automation("Evening summary", shop, false),
	);
	const tutor = await space();
	const [due, going] = [
		await topic("Rust ownership", 3 * 24 * HOUR, tutor),
		await topic("Swedish verbs", 9 * HOUR, tutor),
	];
	const old = [];
	for (const [name, ago] of [
		["Compare standing desks", 5 * MINUTE],
		["Orphaned Chromium processes from test runs", 29 * MINUTE],
		["Plan the week in Lisbon", 6 * HOUR],
		["What does the lease say about pets", 9 * HOUR],
		["Rename the photos of the trip", 30 * HOUR],
	] as const)
		old.push(await session(name, ago, fine));
	const [notes, board] = [
		await thing(DocumentKind, "Lisbon packing list", pi),
		await thing(BoardKind, "Kitchen layout", pi),
	];
	const [works, asks] = [
		await session("Find a cheaper phone plan", 0, long),
		await session("Book the dentist", 0, wonders),
	];
	await say(works, "Which plan is cheapest for me?");
	await say(asks, "Find me a time at the dentist.");
	await touched(selling.conversation, 3 * HOUR);
	return { bakery, shop, baking, selling, failed, evening, tutor, due, going, old, notes, board, works, asks };
}
