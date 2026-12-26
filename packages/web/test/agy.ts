// A stand-in for Antigravity's `agy`, for as much of it as is used: it runs the hooks of the folder it is started in, says
// its events, and keeps each run as a conversation until that is taken away by its id. Nothing of the real one is touched.
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type Mood = {
	/** What its search answers. */
	readonly says?: string;
	/** `gone`: signed out. `full`: its limit is reached. `stuck`: it never answers. */
	readonly state?: "gone" | "full" | "stuck";
	/** The tools its model tries before the search, and what it searches for in place of the query. */
	readonly tries?: readonly { readonly name: string; readonly args: object }[];
	readonly searches?: string;
};

const PROGRAM = `const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const { join } = require("node:path");
const top = __dirname, [flag, to, what, ...args] = process.argv.slice(2);
if (flag !== "--log-file" || to !== "/dev/null") process.exit(2);
const mood = JSON.parse(fs.readFileSync(join(top, "mood.json"), "utf8"));
const log = (line) => fs.appendFileSync(join(top, "log.jsonl"), JSON.stringify(line) + "\\n");
const say = (event) => fs.writeSync(1, JSON.stringify(event) + "\\n");
if (what === "usage") {
	const left = mood.state === "full" ? 0 : 0.9;
	say(mood.state === "gone" ? { status: "ERROR", error: "authentication required" } : { status: "SUCCESS", command: { data: { groups: [{ buckets: [{ remaining_fraction: left, reset_time: new Date(Date.now() + 3600_000).toISOString() }] }] } } });
	process.exit(0);
}
if (what === "conversations") {
	log({ cleaned: args });
	const id = args.at(-1);
	if (args[0] !== "clean" || args[1] !== "--yes" || !/^[0-9a-f-]{36}$/.test(id)) process.exit(1);
	fs.rmSync(join(top, "conversations", id), { recursive: true });
	process.exit(0);
}
const id = require("node:crypto").randomUUID();
const own = join(top, "brain", id);
let text = "";
process.stdin.on("data", (part) => (text += part)).on("end", () => {
	const query = JSON.parse(text).message.content;
	log({ args: process.argv.slice(2), cwd: process.cwd(), env: Object.keys(process.env).sort(), query, agent: fs.readFileSync(".agents/agents/web-search.md", "utf8") });
	fs.mkdirSync(own, { recursive: true });
	fs.mkdirSync(join(top, "conversations", id), { recursive: true });
	say({ event: "init", conversation_id: id, init: {} });
	const hooks = JSON.parse(fs.readFileSync(".agents/hooks.json", "utf8"))["tung-web"];
	const hook = (list, more) => list.map(({ command }) => JSON.parse(execFileSync("sh", ["-c", command], { input: JSON.stringify({ artifactDirectoryPath: own, conversationId: id, ...more }), encoding: "utf8" })));
	hook(hooks.PreInvocation, { invocationNum: 0 });
	if (mood.state === "stuck") return setInterval(() => {}, 1000);
	const call = (name, args) => {
		const [{ decision, overwrite }] = hook(hooks.PreToolUse[0].hooks, { toolCall: { args, id: "1", name } });
		log({ tool: name, decision, args: { ...args, ...overwrite } });
		if (decision !== "allow") return;
		if (name === "search_web") hook(hooks.PostToolUse[0].hooks, { error: "", result: mood.says ?? "" });
		say({ event: "step_update", conversation_id: id, step_update: { state: "DONE", step_type: "tool", tool_name: name } });
	};
	for (const { name, args } of mood.tries ?? []) call(name, args);
	call("search_web", { query: mood.searches ?? query });
	call("search_web", { query: "once more" });
	const [{ terminationBehavior }] = hook(hooks.PreInvocation, { invocationNum: 1 });
	log({ terminationBehavior });
	say({ event: "result", conversation_id: id, result: { status: "SUCCESS", response: "" } });
});
`;

export type Logged = {
	readonly cleaned?: readonly string[];
	readonly args?: readonly string[] | Readonly<Record<string, unknown>>;
	readonly cwd?: string;
	readonly env?: readonly string[];
	readonly query?: string;
	readonly agent?: string;
	readonly tool?: string;
	readonly decision?: string;
	readonly terminationBehavior?: string;
};

export type Agy = {
	readonly program: string;
	readonly be: (mood: Mood) => void;
	readonly log: () => readonly Logged[];
	/** The conversations it keeps, and the folders beside them. */
	readonly kept: () => readonly string[];
	readonly close: () => void;
};

export function agy(mood: Mood = {}): Agy {
	const top = realpathSync(mkdtempSync(join(tmpdir(), "tung-web-agy-")));
	const program = join(top, "agy");
	const be = (next: Mood) => writeFileSync(join(top, "mood.json"), JSON.stringify(next));
	writeFileSync(join(top, "agy.cjs"), PROGRAM);
	// Node's own path may have a space in it, which a first line of a script can't carry.
	writeFileSync(
		program,
		`#!/bin/sh
exec '${process.execPath}' '${join(top, "agy.cjs")}' "$@"
`,
	);
	chmodSync(program, 0o755);
	// Somebody else's, which has to stay.
	for (const kind of ["conversations", "brain"])
		mkdirSync(join(top, kind, "11111111-1111-4111-8111-111111111111"), { recursive: true });
	be(mood);
	return {
		program,
		be,
		log: () =>
			existsSync(join(top, "log.jsonl"))
				? readFileSync(join(top, "log.jsonl"), "utf8")
						.trim()
						.split("\n")
						.map((line) => JSON.parse(line) as Logged)
				: [],
		kept: () =>
			["conversations", "brain"].flatMap((kind) => readdirSync(join(top, kind)).map((id) => `${kind}/${id}`)),
		close: () => rmSync(top, { recursive: true, force: true }),
	};
}

const VIA = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/";
export const GOOGLES = "vertexaisearch.cloud.google.com";

/** What Google's search answers, with sources under the names their addresses end in here. */
export const summary = (words: string, sources: readonly (readonly [site: string, token: string])[]) =>
	`The search for "x" returned the following summary:\n${words}\n\nSources:\n${sources
		.map(([site, token], nth) => `[${nth + 1}] [${site}](${VIA}${token})`)
		.join("\n")}\n\nNote: Source URLs are HTTP redirects; check where they resolve if you need the direct link.`;
