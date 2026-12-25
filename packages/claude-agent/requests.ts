// Pi's requests for Claude, each answered by a Claude Code: one that has the conversation already, else one that goes on
// where Claude Code's own session of it is, else one begun with the conversation written down. Which of them it was never
// shows in the answer, only in how much of it Claude had in its cache.
import type { query as Ask, ThinkingConfig } from "@anthropic-ai/claude-agent-sdk";
import type { Api, Model, Provider } from "@earendil-works/pi-roam/v1";
import {
	type AnthropicMessagesCompat,
	type AssistantMessage,
	type AssistantMessageEventStream,
	createAssistantMessageEventStream,
	type SimpleStreamOptions,
	type TranscriptContext,
} from "@earendil-works/pi-roam/v1/worker";
import { Answer } from "./answer.ts";
import { answerOf, callsOf, conversationOf, turnOf } from "./conversation.ts";
import { Kept } from "./kept.ts";
import { PROGRAM } from "./program.ts";
import { type Asked, Running } from "./running.ts";
import { Programs } from "./watch.ts";

/** How long one that has nothing to do is kept: going on without it takes a moment longer, no more. */
const IDLE = 5 * 60 * 1000;
/** The same while Claude waits for a call's result: then what it had in its cache is likely gone too. */
const CALLING = 60 * 60 * 1000;
/** A conversation and a few of its agents side by side. */
const MOST = 6;
/** How long they have to end when Pi does. */
const LAST = 1000;

const BUDGETS = { minimal: 1024, low: 4096, medium: 10_240, high: 20_480, xhigh: 32_000, max: 32_000 } as const;
const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;

/** How `model` thinks at Pi's level: as far as it sees fit within an effort, or up to so many tokens. */
export function thinkingOf(
	model: Model<Api>,
	{ reasoning, thinkingBudgets }: Pick<SimpleStreamOptions, "reasoning" | "thinkingBudgets">,
	maxTokens: number,
): Pick<Asked, "thinking" | "effort"> {
	if (reasoning === undefined || !model.reasoning) return { thinking: { type: "disabled" }, effort: null };
	// Pi's own mark at the models that think for themselves; it is on the definition whatever asks the model.
	const adaptive = (model.compat as AnthropicMessagesCompat | undefined)?.forceAdaptiveThinking === true;
	if (adaptive) {
		const named = model.thinkingLevelMap?.[reasoning] ?? reasoning;
		const effort = EFFORTS.find((one) => one === named) ?? (named === "minimal" ? "low" : "high");
		return { thinking: { type: "adaptive", display: "summarized" }, effort };
	}
	const asked = thinkingBudgets?.[reasoning as keyof typeof thinkingBudgets] ?? BUDGETS[reasoning];
	const budgetTokens = Math.max(1024, Math.min(asked, maxTokens - 1024));
	return { thinking: { type: "enabled", budgetTokens, display: "summarized" } satisfies ThinkingConfig, effort: null };
}

type Warm = { readonly running: Running; timer?: ReturnType<typeof setTimeout>; used: number };

export class Requests {
	readonly #ask: () => typeof Ask;
	readonly #kept: Kept;
	readonly #programs = new Programs();
	readonly #warm = new Set<Warm>();
	readonly #all = new Set<Running>();
	readonly #idle: number;
	#closed = false;

	/** `ask`: the SDK's `query`, asked for at the first request. */
	constructor(ask: () => typeof Ask, kept: Kept = new Kept(), idle: number = IDLE) {
		this.#ask = ask;
		this.#kept = kept;
		this.#idle = idle;
	}

	provider(id: string, name: string): Provider {
		return {
			...{ id, name, auth: {}, getModels: () => [] },
			// What only one maker's API takes means nothing here.
			stream: (model, context, options) => this.answer(model, context, options as SimpleStreamOptions),
			streamSimple: (model, context, options) => this.answer(model, context, options),
		};
	}

	answer(
		model: Model<Api>,
		context: TranscriptContext,
		options: SimpleStreamOptions = {},
	): AssistantMessageEventStream {
		const stream = createAssistantMessageEventStream();
		const answer = new Answer(model);
		const { message } = answer;
		void this.#answer(model, context, options, answer, stream).then(
			() => {
				const { stopReason: reason } = message;
				if (reason === "stop" || reason === "length" || reason === "toolUse")
					stream.push({ type: "done", reason, message });
			},
			(error: unknown) => {
				const reason = options.signal?.aborted === true ? "aborted" : "error";
				message.stopReason = reason;
				message.errorMessage =
					reason === "aborted" ? "Stopped." : error instanceof Error ? error.message : String(error);
				stream.push({ type: "error", reason, error: message });
			},
		);
		return stream;
	}

	async #answer(
		model: Model<Api>,
		context: TranscriptContext,
		options: SimpleStreamOptions,
		answer: Answer,
		stream: AssistantMessageEventStream,
	): Promise<void> {
		if (this.#closed) throw new Error("Pi is starting again. Connection closed.");
		const { system, tools, items } = conversationOf(context.messages, model.id);
		const maxTokens = Math.min(options.maxTokens ?? model.maxTokens, model.maxTokens);
		const asked: Asked = {
			program: options.env?.[PROGRAM] ?? "claude",
			system,
			model: model.id,
			...thinkingOf(model, options, maxTokens),
			maxTokens,
		};
		// Pi's one word for a request nothing follows: a summary, a title.
		const once = options.cacheRetention === "none";
		const owner = once ? undefined : (options.sessionId ?? "");
		const on = (event: Parameters<Answer["take"]>[0]) => {
			for (const told of answer.take(event)) stream.push(told);
			return answer.ended;
		};

		const found = once ? undefined : [...this.#warm].find(({ running }) => running.more(asked, items) !== undefined);
		const more = found?.running.more(asked, items);
		if (found !== undefined && more !== undefined) {
			this.#take(found);
			await this.#step(found, more, tools, on, owner, options.signal, answer.message);
			return;
		}

		await this.#kept.ready();
		options.signal?.throwIfAborted();
		// One that has this conversation but can't go on with it lets go of its session first.
		const stale = [...this.#warm].filter(({ running }) => running.known[0]?.key === items[0]?.key);
		const at = turnOf(items);
		const resume = await this.#kept.resume(items.slice(0, at), owner, model.id);
		for (const one of stale)
			if (one.running.id === resume?.id && (!resume.copy || resume.leaves !== undefined)) {
				this.#drop(one);
				await one.running.ended;
			}
		options.signal?.throwIfAborted();
		if (this.#closed) throw new Error("Pi is starting again. Connection closed.");
		const place = { ask: this.#ask(), programs: this.#programs, folder: this.#kept.folder };
		const running = new Running(place, asked, tools, !once, resume);
		const one: Warm = { running, used: Date.now() };
		this.#all.add(running);
		void running.ended.then(() => this.#all.delete(running));
		try {
			await this.#step(one, items.slice(at), tools, on, owner, options.signal, answer.message);
		} finally {
			// Claude Code has a copy of its own once it named it.
			const { id } = one.running;
			if (resume !== undefined) await this.#kept.left(resume, id !== "" && id !== resume.id);
		}
	}

	/** One step of `one`; `owner`: whose conversation it is, none for one nothing follows. */
	async #step(
		one: Warm,
		items: Parameters<Running["step"]>[0],
		tools: Parameters<Running["step"]>[1],
		on: Parameters<Running["step"]>[2],
		owner: string | undefined,
		signal: AbortSignal | undefined,
		message: AssistantMessage,
	): Promise<void> {
		const { running } = one;
		const note = async () => {
			const { id, known, asked } = running;
			if (id === "") return;
			if (owner === undefined) await this.#kept.forget({ id, owner: "", model: asked.model, known });
			else await this.#kept.note({ id, owner, model: asked.model, known });
		};
		try {
			await running.step(items, tools, on, signal);
		} catch (error) {
			running.close();
			await note();
			throw error;
		}
		const { key, content } = answerOf(message, message.model);
		running.answered(key, message.stopReason === "toolUse" ? callsOf(content) : []);
		// Where the answer was cut short Claude Code would ask on by itself.
		if (owner === undefined || message.stopReason === "length") {
			running.close();
			if (owner === undefined) await running.ended;
		} else this.#keep(one, message.stopReason === "toolUse" ? CALLING : this.#idle);
		await note();
	}

	#take(one: Warm): void {
		clearTimeout(one.timer);
		this.#warm.delete(one);
	}

	#keep(one: Warm, idle: number): void {
		if (this.#closed) {
			one.running.close();
			return;
		}
		one.used = Date.now();
		one.timer = setTimeout(() => this.#drop(one), idle);
		one.timer.unref();
		this.#warm.add(one);
		const over = [...this.#warm].sort((a, b) => a.used - b.used).slice(0, -MOST);
		for (const old of over) this.#drop(old);
	}

	#drop(one: Warm): void {
		this.#take(one);
		one.running.close();
	}

	/** Ends all there is, a moment left to it to write down what it has; no request is answered after. */
	async close(): Promise<void> {
		this.#closed = true;
		const all = [...this.#all];
		for (const running of all) running.close();
		const late = new Promise((resolve) => setTimeout(resolve, LAST).unref());
		await Promise.race([late, Promise.all(all.map(({ ended }) => ended))]);
		this.#programs.close();
	}
}
