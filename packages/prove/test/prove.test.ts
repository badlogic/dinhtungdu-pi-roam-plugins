// When the prompt comes and when it doesn't, with a real server and real repositories: every agent answers by a script.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
	agentTool,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	sessionOf,
	ThingsList,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { inputAuthor } from "@earendil-works/pi-roam/v1/harness";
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
import { TasksKind } from "../../tasks/contract.ts";
import { mayBeSeen } from "../change.ts";
import { FINISH } from "../tools.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const bash = (command: string) => callAnswer("bash", { command });
const spawn = (task: string) =>
	callAnswer("codemode", {
		code: `return await tools.pi__subagents__tools__spawn(${JSON.stringify({ name: task, task, once: true, tools: [] })});`,
	});

let t: TestServer;
let owner: PagePerson;
let top: string;
let nth = 0;
before(async () => {
	top = await realpath(await mkdtemp(join(tmpdir(), "prove-")));
	t = await testServer({ plugins: [at("../"), TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
});
after(async () => {
	await t?.close(context);
	await rm(top, { recursive: true, force: true });
});

/** A session in a repository of its own whose agent answers by `script`; `say` answers how often the prompt has come by then. */
async function session(script: Parameters<typeof testModelProvider>[1]["script"]) {
	const folder = join(top, `shop${++nth}`);
	const git = (...args: string[]) => promisify(execFile)("git", args, { cwd: folder });
	await promisify(execFile)("git", ["init", "-q", "-b", "main", folder]);
	await git("config", "user.name", "Ann");
	await git("config", "user.email", "ann@example.com");
	await writeFile(join(folder, "index.html"), "<h1>Shop</h1>\n");
	await git("add", ".");
	await git("commit", "-qm", "The shop");
	const own = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const provider = await testModelProvider(t, { workspace: pi, by: owner, name: `M${nth}`, script }, context);
		const machines = await ctx.get(ThingsList, { workspace: pi, kind: ThisDevice.name, from: "" });
		const { rows } = await until(machines.list, (now) => now.rows.length > 0, within("this device", ctx));
		const location = { machine: rows[0]?.thing as string as MachineId, folder: folder as FolderPath };
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const input = { location: { kind: "folder", location }, model } as const;
		const by = { kind: "person", person: owner.person } as const;
		return (await makeWorkspace(things, SessionWorkspace, { workspace: pi, name: "Shop", input, by }, ctx)).workspace;
	}, context);
	const prompts = async () =>
		(await t.client(owner, context)).root(async (ctx) => {
			const held = withTicks(
				await ctx.get(AgentConversation, { session: sessionOf(own), conversation: ROOT_MAIN }),
				"read",
			);
			const { items } = await held!.entries({ order: "ascending", limit: 100 }, ctx);
			return items.filter((entry) => inputAuthor(entry as never)?.kind === "plugin").length;
		}, context);
	const say = async (text: string) => {
		const answers = () =>
			t.host.root(
				async (ctx) => (await ctx.get(SessionControl, { session: sessionOf(own) })).answer({ entries: 100 }, ctx),
				context,
			);
		const were = (await answers()).answers.length;
		await t.host.root(async (ctx) => {
			const author = { kind: "person", person: owner.person, name: "Ann" } as const;
			const control = await ctx.get(SessionControl, { session: sessionOf(own) });
			await control.send({ text, author, requestId: crypto.randomUUID() }, ctx);
		}, context);
		for (let tries = 0; tries < 400; tries++) {
			await new Promise((resolve) => setTimeout(resolve, 50));
			const now = await answers();
			if (now.state === "idle" && now.answers.length > were) return prompts();
		}
		throw new Error("it never came to rest");
	};
	return { folder, git, say };
}

it("comes once after a change a person can use, and not after talk, words or tests", async () => {
	const { say } = await session([
		bash("cat index.html"),
		"It is a shop.",
		bash("echo hello > README.md; mkdir test; echo 1 > test/a.js"),
		"Written.",
		bash("echo '<p>Open</p>' >> index.html; git add -A; git commit -qm Open"),
		"It says so.",
		"Nobody could try it.",
		"You are welcome.",
	]);
	assert.equal(await say("What is this?"), 0);
	assert.equal(await say("Write a readme and a test."), 0);
	assert.equal(await say("Say that it is open."), 1);
	assert.equal(await say("Thanks."), 1);
});

it("doesn't come again for what a fresh agent tried after it was mended, and comes for what nobody tried", async () => {
	const change = (word: string) => bash(`echo '<p>${word}</p>' >> index.html`);
	const { say } = await session([
		change("one"),
		"Done.",
		spawn("first"),
		change("mended"),
		spawn("second"),
		"It was tried.",
		change("two"),
		"Done.",
		change("three"),
		"Mended, not tried.",
		change("four"),
		"Mended, not tried.",
		change("five"),
		"Mended, not tried.",
	]);
	assert.equal(await say("One, please."), 1);
	assert.equal(await say("Two, please."), 4, "three times at most");
});

it("counts neither what was there before nor what a pull brought", async () => {
	const { folder, git, say } = await session([
		bash("git add -A; git commit -qm Mine"),
		"Committed.",
		bash("git pull -q ../elsewhere main"),
		"Pulled.",
	]);
	await writeFile(join(folder, "index.html"), "<h1>My shop</h1>\n");
	assert.equal(await say("Commit what I did."), 0);
	const elsewhere = join(top, "elsewhere");
	await promisify(execFile)("git", ["clone", "-q", folder, elsewhere]);
	await writeFile(join(elsewhere, "cart.html"), "<h1>Cart</h1>\n");
	const when = { GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z", GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z" };
	const who = ["-c", "user.name=Kim", "-c", "user.email=kim@example.com"];
	const run = (...args: string[]) =>
		promisify(execFile)("git", [...who, ...args], { cwd: elsewhere, env: { ...process.env, ...when } });
	await run("add", ".");
	await run("commit", "-qm", "A cart");
	assert.equal(await say("Pull."), 0);
	assert.match((await git("log", "-1", "--format=%s")).stdout, /A cart/);
});

it("knows by its name what nobody sees", () => {
	for (const path of [
		"docs/a.md",
		"src/a.test.ts",
		"tests/a.py",
		"package-lock.json",
		".github/ci.yml",
		"tsconfig.json",
	])
		assert.equal(mayBeSeen([path]), false, path);
	for (const path of ["src/a.ts", "index.html", "public/logo.svg", "cli.py", "package.json"])
		assert.equal(mayBeSeen(["README.md", path]), true, path);
});

it("names Tasks' tool as Tasks does", async () => {
	assert.equal(FINISH, agentTool(TasksKind.name, "finish"));
	assert.match(await readFile(at("../../tasks/worker.ts"), "utf8"), /name: "finish"/);
});
