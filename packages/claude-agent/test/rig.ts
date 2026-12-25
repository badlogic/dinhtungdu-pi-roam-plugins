// Pi's side of a conversation with Claude Code, without a Pi: what it said, what came back, and what it carried out.
import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";
import type { Api, Model } from "@earendil-works/pi-roam/v1";
import {
	type AssistantMessage,
	type AssistantMessageEvent,
	type Message,
	normalizeContext,
	type SimpleStreamOptions,
	type Tool,
} from "@earendil-works/pi-roam/v1/worker";
import { Kept } from "../kept.ts";
import { PROGRAM } from "../program.ts";
import { Requests } from "../requests.ts";
import { anthropic, type Body, type Reply } from "./anthropic.ts";

/** The Claude Code the SDK brings, at the version it was made for. */
export const CLAUDE = createRequire(import.meta.url)
	.resolve(`@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}/package.json`)
	.replace("package.json", "claude");

export const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

export const HAIKU = {
	...{ id: "claude-haiku-4-5", name: "Claude Haiku 4.5", api: "claude-agent-sdk", provider: "claude", baseUrl: "" },
	...{ reasoning: true, input: ["text", "image"], contextWindow: 200_000, maxTokens: 64_000 },
	cost: { input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 },
} as Model<Api>;
export const SONNET = {
	...HAIKU,
	...{ id: "claude-sonnet-5-5", compat: { forceAdaptiveThinking: true }, thinkingLevelMap: { xhigh: "xhigh" } },
} as Model<Api>;

export const tool = (name: string, description = `Does ${name}`): Tool => ({
	...{ name, description },
	parameters: { type: "object", properties: { path: { type: "string" } } },
});
export const system = (content: string, tools: Tool[] = [tool("read"), tool("bash")]): Message => ({
	...{ role: "system", content, toolsAdded: tools, timestamp: 0 },
});
export const user = (content: Extract<Message, { role: "user" }>["content"]): Message => ({
	...{ role: "user", content, timestamp: 0 },
});
export const result = (
	toolCallId: string,
	content: string | Extract<Message, { role: "toolResult" }>["content"],
	isError = false,
) =>
	({
		...{ role: "toolResult", toolCallId, toolName: "read", isError, timestamp: 0 },
		content: typeof content === "string" ? [{ type: "text", text: content }] : content,
	}) as Message;

export async function rig(reply: (body: Body, nth: number) => Reply, idle?: number) {
	const top = realpathSync(mkdtempSync(join(tmpdir(), "claude-agent-")));
	const server = await anthropic(reply);
	const before = { ...process.env };
	Object.assign(process.env, { ANTHROPIC_BASE_URL: server.url, ANTHROPIC_API_KEY: "made-up", CLAUDE_CONFIG_DIR: top });
	const kept = () => new Kept(join(top, "kept"), top);
	let requests = new Requests(() => query, kept(), idle);
	const events: AssistantMessageEvent[] = [];
	const ask = async (
		messages: readonly Message[],
		options: SimpleStreamOptions & {
			readonly model?: Model<Api>;
			readonly on?: (event: AssistantMessageEvent) => void;
		} = {},
	): Promise<AssistantMessage> => {
		const { model = HAIKU, on, ...rest } = options;
		const context = normalizeContext({ messages: [...messages] });
		const stream = requests.answer(model, context, { sessionId: "one", env: { [PROGRAM]: CLAUDE }, ...rest });
		for await (const event of stream) {
			events.push(event);
			on?.(event);
		}
		return stream.result();
	};
	return {
		...{ top, server, ask, events },
		/** What Pi does when it starts again: everything ends, and what is kept is read anew. */
		restart: async () => {
			await requests.close();
			requests = new Requests(() => query, kept(), idle);
		},
		/** The Claude Codes of this test that run. */
		running: () => running(top),
		close: async () => {
			await requests.close();
			server.close();
			process.env = before;
			rmSync(top, { recursive: true, force: true, maxRetries: 5 });
		},
	};
}

/** The programs whose folder is under `top`, by process id. */
export function running(top: string): string[] {
	const all = execFileSync("ps", ["-Eww", "-axo", "pid=,command="], { encoding: "utf8", maxBuffer: 1e9 }).split("\n");
	return all
		.filter((line) => line.includes("--input-format stream-json") && line.includes(`CLAUDE_CONFIG_DIR=${top}`))
		.map((line) => line.trim().split(" ")[0] ?? "");
}
