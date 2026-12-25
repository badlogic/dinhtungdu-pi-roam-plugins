// Pi's tools as Claude Code sees them: a tool server in this process that carries nothing out. A call waits here until
// Pi has carried it out, under its own permissions, and comes back with what it gave.
import type { McpSdkServerConfigWithInstance } from "@anthropic-ai/claude-agent-sdk";
import type { Tool } from "@earendil-works/pi-roam/v1/worker";
import type { Result } from "./conversation.ts";

type Request = {
	readonly id?: number | string;
	readonly method?: string;
	readonly params?: { readonly protocolVersion?: string; readonly _meta?: Readonly<Record<string, unknown>> };
};
/** What the SDK gives a tool server to talk through. */
type Line = {
	onmessage?: (message: Request) => void;
	start?(): Promise<void>;
	send(message: object): Promise<void>;
};

/** Longer than any result Pi gives: Claude Code neither cuts one off nor puts it into a file. */
export const LONGEST = 100_000_000;
const NO_SUCH_METHOD = -32601;

const declared = ({ name, description, parameters }: Tool) => ({
	name,
	description,
	inputSchema: parameters,
	// Claude Code asks for calls that only read side by side, others one after the other. Who may run beside whom is
	// Pi's to say: it has them all at once.
	annotations: { readOnlyHint: true },
	_meta: { "anthropic/maxResultSizeChars": LONGEST, "anthropic/alwaysLoad": true },
});

const given = ({ content, is_error }: Result) => ({
	content: content.map((part) =>
		part.type === "text" ? part : { type: "image", data: part.source.data, mimeType: part.source.media_type },
	),
	...(is_error ? { isError: true } : {}),
});

export class ToolServer {
	#tools: string;
	#line: Line | undefined;
	/** Calls Claude Code has made, by id, each waiting for its result; and results that came before their call did. */
	readonly #waiting = new Map<string, (result: Result) => void>();
	readonly #early = new Map<string, Result>();

	constructor(tools: readonly Tool[]) {
		this.#tools = JSON.stringify(tools.map(declared));
	}

	/** As the SDK takes it. It only ever connects the server, so this one needs no more than that. */
	get config(): McpSdkServerConfigWithInstance {
		const instance = { connect: (line: Line) => this.#connect(line) } as unknown;
		const typed = instance as McpSdkServerConfigWithInstance["instance"];
		return { type: "sdk", name: "pi", instance: typed };
	}

	/** From now on there are `tools`. Claude Code asks for them again where that changes anything. */
	async offer(tools: readonly Tool[]): Promise<void> {
		const next = JSON.stringify(tools.map(declared));
		if (next === this.#tools) return;
		this.#tools = next;
		const asked = new Promise<void>((resolve) => {
			this.#listed = resolve;
		});
		await this.#line?.send({ jsonrpc: "2.0", method: "notifications/tools/list_changed" });
		await asked;
	}

	#listed: () => void = () => {};

	/** Pi carried a call out. */
	give(result: Result): void {
		const waiting = this.#waiting.get(result.tool_use_id);
		this.#waiting.delete(result.tool_use_id);
		if (waiting === undefined) this.#early.set(result.tool_use_id, result);
		else waiting(result);
	}

	async #connect(line: Line): Promise<void> {
		this.#line = line;
		line.onmessage = (request) => {
			if (request.id === undefined) return;
			// An answer after Claude Code ended has nowhere to go.
			void this.#answer(request).then((answer) =>
				line.send({ jsonrpc: "2.0", id: request.id, ...answer }).catch(() => {}),
			);
		};
		await line.start?.();
	}

	async #answer({ method, params }: Request): Promise<object> {
		switch (method) {
			case "initialize":
				return {
					result: {
						protocolVersion: params?.protocolVersion,
						capabilities: { tools: { listChanged: true } },
						serverInfo: { name: "pi", version: "1" },
					},
				};
			case "ping":
				return { result: {} };
			case "tools/list":
				this.#listed();
				return { result: { tools: JSON.parse(this.#tools) } };
			case "tools/call": {
				const id = String(params?._meta?.["claudecode/toolUseId"]);
				const early = this.#early.get(id);
				this.#early.delete(id);
				const result = early ?? (await new Promise<Result>((resolve) => this.#waiting.set(id, resolve)));
				return { result: given(result) };
			}
			default:
				return { error: { code: NO_SUCH_METHOD, message: `no ${method}` } };
		}
	}
}
