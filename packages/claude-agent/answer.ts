// Claude's answer as it comes in, told as Pi's own providers tell theirs.
import type { SDKPartialAssistantMessage } from "@anthropic-ai/claude-agent-sdk";
import type { Api, Model } from "@earendil-works/pi-roam/v1";
import {
	type AssistantMessage,
	type AssistantMessageEvent,
	calculateCost,
	parseStreamingJson,
	parseToolCallArguments,
	type StopReason,
} from "@earendil-works/pi-roam/v1/worker";
import { API } from "./program.ts";
import { Trouble } from "./trouble.ts";

type Streamed = SDKPartialAssistantMessage["event"];
type Used = {
	readonly input_tokens?: number | null;
	readonly output_tokens?: number | null;
	readonly cache_read_input_tokens?: number | null;
	readonly cache_creation_input_tokens?: number | null;
	readonly cache_creation?: { readonly ephemeral_1h_input_tokens?: number | null } | null;
	readonly output_tokens_details?: { readonly thinking_tokens?: number | null } | null;
};

const STOPS: Readonly<Record<string, StopReason>> = {
	end_turn: "stop",
	stop_sequence: "stop",
	pause_turn: "stop",
	tool_use: "toolUse",
	max_tokens: "length",
	model_context_window_exceeded: "length",
};

/** Words Pi knows as a passing trouble: it asks again by itself. */
const BROKEN = "Connection lost in the middle of the answer.";

export class Answer {
	readonly message: AssistantMessage;
	readonly #model: Model<Api>;
	/** Where each block of Claude's is in the message, and a call's arguments as far as they came. */
	readonly #at = new Map<number, number>();
	readonly #args = new Map<number, string>();
	#begun = false;
	ended = false;

	constructor(model: Model<Api>, now: number = Date.now()) {
		this.#model = model;
		this.message = {
			role: "assistant",
			content: [],
			api: API,
			provider: model.provider,
			model: model.id,
			usage: {
				...{ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0 },
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
			},
			stopReason: "stop",
			timestamp: now,
		};
	}

	/** Takes `event` in; what Pi is told of it. */
	take(event: Streamed): AssistantMessageEvent[] {
		const { message: partial } = this;
		switch (event.type) {
			case "message_start":
				// Claude Code began again: what Pi was told already can't be taken back.
				if (this.#begun) throw new Trouble(BROKEN);
				this.#begun = true;
				partial.responseId = event.message.id;
				if (event.message.model !== partial.model) partial.responseModel = event.message.model;
				this.#used(event.message.usage);
				return [{ type: "start", partial }];
			case "content_block_start":
				return this.#open(event.index, event.content_block);
			case "content_block_delta":
				return this.#more(event.index, event.delta);
			case "content_block_stop":
				return this.#close(event.index);
			case "message_delta": {
				this.#used(event.usage);
				const stop = event.delta.stop_reason;
				if (stop === null) return [];
				partial.rawStopReason = stop;
				if (stop === "refusal") throw new Trouble("Claude declined to answer this.");
				partial.stopReason = STOPS[stop] ?? "stop";
				return [];
			}
			case "message_stop":
				this.ended = true;
				return [];
			default:
				return [];
		}
	}

	#open(
		index: number,
		block: Extract<Streamed, { type: "content_block_start" }>["content_block"],
	): AssistantMessageEvent[] {
		const { message: partial } = this;
		const contentIndex = partial.content.length;
		if (block.type === "text") partial.content.push({ type: "text", text: "" });
		else if (block.type === "thinking") partial.content.push({ type: "thinking", thinking: "" });
		else if (block.type === "redacted_thinking")
			partial.content.push({ type: "thinking", thinking: "", redacted: true, thinkingSignature: block.data });
		else if (block.type === "tool_use") {
			partial.content.push({ type: "toolCall", id: block.id, name: block.name, arguments: {} });
			this.#args.set(index, "");
		} else return [];
		this.#at.set(index, contentIndex);
		const kind = block.type === "text" ? "text" : block.type === "tool_use" ? "toolcall" : "thinking";
		return [{ type: `${kind}_start`, contentIndex, partial }];
	}

	#more(index: number, delta: Extract<Streamed, { type: "content_block_delta" }>["delta"]): AssistantMessageEvent[] {
		const { message: partial } = this;
		const contentIndex = this.#at.get(index);
		const block = contentIndex === undefined ? undefined : partial.content[contentIndex];
		if (block === undefined || contentIndex === undefined) return [];
		if (delta.type === "text_delta" && block.type === "text") {
			block.text += delta.text;
			return [{ type: "text_delta", contentIndex, delta: delta.text, partial }];
		}
		if (delta.type === "thinking_delta" && block.type === "thinking") {
			block.thinking += delta.thinking;
			return [{ type: "thinking_delta", contentIndex, delta: delta.thinking, partial }];
		}
		if (delta.type === "signature_delta" && block.type === "thinking") {
			block.thinkingSignature = `${block.thinkingSignature ?? ""}${delta.signature}`;
			return [];
		}
		if (delta.type === "input_json_delta" && block.type === "toolCall") {
			const args = `${this.#args.get(index) ?? ""}${delta.partial_json}`;
			this.#args.set(index, args);
			block.arguments = parseStreamingJson(args);
			return [{ type: "toolcall_delta", contentIndex, delta: delta.partial_json, partial }];
		}
		return [];
	}

	#close(index: number): AssistantMessageEvent[] {
		const { message: partial } = this;
		const contentIndex = this.#at.get(index);
		const block = contentIndex === undefined ? undefined : partial.content[contentIndex];
		if (block === undefined || contentIndex === undefined) return [];
		if (block.type === "text") return [{ type: "text_end", contentIndex, content: block.text, partial }];
		if (block.type === "thinking") return [{ type: "thinking_end", contentIndex, content: block.thinking, partial }];
		Object.assign(block, parseToolCallArguments(this.#args.get(index) || "{}"));
		return [{ type: "toolcall_end", contentIndex, toolCall: block, partial }];
	}

	/** The tokens as counted so far: each count comes whole, and one left out stays. */
	#used(used: Used): void {
		const { usage } = this.message;
		usage.input = used.input_tokens ?? usage.input;
		usage.output = used.output_tokens ?? usage.output;
		usage.cacheRead = used.cache_read_input_tokens ?? usage.cacheRead;
		usage.cacheWrite = used.cache_creation_input_tokens ?? usage.cacheWrite;
		const hour = used.cache_creation?.ephemeral_1h_input_tokens;
		if (hour !== undefined && hour !== null) usage.cacheWrite1h = hour;
		const thinking = used.output_tokens_details?.thinking_tokens;
		if (thinking !== undefined && thinking !== null) usage.reasoning = thinking;
		usage.totalTokens = usage.input + usage.output + usage.cacheRead + usage.cacheWrite;
		// At Anthropic's list price. A plan isn't billed for it: the README and the provider's settings say so.
		usage.cost = calculateCost(this.#model, usage);
	}
}
