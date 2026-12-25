// One running Claude Code with one conversation in it. It answers a step at a time: a step ends with Claude's words, or
// with the calls it makes, which wait in Claude Code until Pi comes back with their results. So a run of many steps is
// one conversation to Claude, its cache with it. What Pi had carried out is all it does: no tool, setting, hook, memory
// or server of Claude Code's own is on.
import { randomUUID } from "node:crypto";
import type {
	query as Ask,
	EffortLevel,
	Options,
	Query,
	SDKMessage,
	SDKRateLimitInfo,
	SDKUserMessage,
	SpawnedProcess,
	ThinkingConfig,
} from "@anthropic-ai/claude-agent-sdk";
import type { Tool } from "@earendil-works/pi-roam/v1/worker";
import type { Item, Result, Said } from "./conversation.ts";
import type { Known, Resume } from "./kept.ts";
import { LONGEST, ToolServer } from "./tools.ts";
import { Trouble, troubleOf } from "./trouble.ts";
import type { Programs } from "./watch.ts";

/** How Claude is asked, the same for as long as one runs. */
export type Asked = {
	readonly program: string;
	readonly system: string;
	readonly model: string;
	readonly thinking: ThinkingConfig;
	readonly effort: EffortLevel | null;
	readonly maxTokens: number;
};

export type Place = {
	readonly ask: typeof Ask;
	readonly programs: Programs;
	/** Where Claude Code is started. */
	readonly folder: string;
};

type Event = Extract<SDKMessage, { type: "stream_event" }>["event"];
type Step = { readonly on: (event: Event) => boolean; readonly end: (trouble?: unknown) => void };

/**
 * Claude Code tells the model a little about the machine by itself, and there is no switch for it. In a conversation of
 * Pi's that would be wrong without a word on it.
 */
const ABOUT =
	"Notes on an environment or a working directory that name a folder `not-where-your-tools-work` are about the program that carries this conversation. Where your tools work is what is said above and by the tools themselves.";

/** Where a turn goes on from results alone, Claude Code needs something said. */
const GO_ON: Said = { type: "text", text: "<system-reminder>\nThe results are in. Go on.\n</system-reminder>" };

function environment(maxTokens: number): Record<string, string | undefined> {
	const on = "1";
	return {
		...process.env,
		// As when a person starts it, also where Pi was started from a Claude Code session.
		CLAUDECODE: undefined,
		CLAUDE_CODE_ENTRYPOINT: undefined,
		CLAUDE_AGENT_SDK_CLIENT_APP: "tung-claude-agent/0.1.0",
		CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(maxTokens),
		// Nothing of its own.
		CLAUDE_CODE_DISABLE_AUTO_MEMORY: on,
		CLAUDE_CODE_DISABLE_CLAUDE_MDS: on,
		CLAUDE_CODE_DISABLE_BUNDLED_SKILLS: on,
		CLAUDE_CODE_DISABLE_GIT_INSTRUCTIONS: on,
		CLAUDE_CODE_DISABLE_WORKFLOWS: on,
		CLAUDE_CODE_DISABLE_CRON: on,
		CLAUDE_CODE_DISABLE_TERMINAL_TITLE: on,
		CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS: on,
		ENABLE_CLAUDEAI_MCP_SERVERS: "false",
		DISABLE_AUTOUPDATER: on,
		// Pi compacts, and Pi picks the model.
		DISABLE_COMPACT: on,
		DISABLE_AUTO_COMPACT: on,
		CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK: on,
		CLAUDE_CODE_DISABLE_MODEL_ACCESS_FALLBACK: on,
		// Pi's tools under their own names, there from the first message, told whole, and as slow as they are.
		CLAUDE_AGENT_SDK_MCP_NO_PREFIX: on,
		ENABLE_TOOL_SEARCH: "false",
		MCP_CONNECTION_NONBLOCKING: "0",
		CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH: String(LONGEST),
		MAX_MCP_OUTPUT_TOKENS: String(LONGEST),
		CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS: "0",
		// An answer that broke off is asked for again by Pi, in sight.
		CLAUDE_CODE_DISABLE_NONSTREAMING_FALLBACK: on,
		CLAUDE_CODE_MAX_RETRIES: "2",
	};
}

/** What a person or Pi says, as one message. */
const spoken = (content: readonly Said[], uuid: string): SDKUserMessage => ({
	type: "user",
	message: { role: "user", content: [...content] as never },
	parent_tool_use_id: null,
	uuid: uuid as `${string}-${string}-${string}-${string}-${string}`,
});

/** What is said to Claude Code, one after the other; `say` answers once it was handed over. */
class Mouth implements AsyncIterable<SDKUserMessage> {
	readonly #said: { readonly message: SDKUserMessage; readonly taken: () => void }[] = [];
	readonly #waiting = new Set<() => void>();
	#wake: () => void = () => {};
	#shut = false;

	say(message: SDKUserMessage): Promise<void> {
		if (this.#shut) return Promise.resolve();
		return new Promise((taken) => {
			this.#waiting.add(taken);
			this.#said.push({ message, taken });
			this.#wake();
		});
	}

	shut(): void {
		this.#shut = true;
		for (const taken of this.#waiting) taken();
		this.#wake();
	}

	async *[Symbol.asyncIterator]() {
		while (!this.#shut) {
			const next = this.#said.shift();
			if (next === undefined) {
				await new Promise<void>((resolve) => {
					this.#wake = resolve;
				});
				continue;
			}
			yield next.message;
			this.#waiting.delete(next.taken);
			next.taken();
		}
	}
}

export class Running {
	readonly asked: Asked;
	/** Pi's messages it has, the ones it was begun with among them. */
	readonly known: Known[];
	/** Claude Code's id of the conversation, once it said so. */
	id = "";
	readonly #query: Query;
	readonly #tools: ToolServer;
	readonly #mouth = new Mouth();
	readonly #programs: Programs;
	#program: SpawnedProcess | undefined;
	#step: Step | undefined;
	/** The calls Claude waits for. */
	#calls: readonly string[] = [];
	/** Where in Claude Code's session the last answer and the last result are. */
	#answered: string | null = null;
	#resulted: string | null = null;
	#over = false;
	#resting: Promise<void> = Promise.resolve();
	#rest: () => void = () => {};
	#limit: SDKRateLimitInfo | undefined;
	#complaint = "";
	readonly #ended: Promise<void>;

	constructor(place: Place, asked: Asked, tools: readonly Tool[], keep: boolean, resume: Resume | undefined) {
		this.asked = asked;
		this.known = [...(resume?.known ?? [])];
		this.#programs = place.programs;
		this.#tools = new ToolServer(tools);
		const options: Options = {
			pathToClaudeCodeExecutable: asked.program,
			cwd: place.folder,
			env: environment(asked.maxTokens),
			spawnClaudeCodeProcess: (how) => {
				this.#program = place.programs.start(how, (complaint) => {
					this.#complaint = complaint;
				});
				return this.#program;
			},
			model: asked.model,
			systemPrompt: { type: "custom", prompt: `${asked.system}\n\n${ABOUT}`, snapshot: false },
			thinking: asked.thinking,
			...(asked.effort === null ? {} : { effort: asked.effort }),
			tools: [],
			settingSources: [],
			strictMcpConfig: true,
			mcpServers: { pi: this.#tools.config },
			allowedTools: ["mcp__pi"],
			// Nothing but Pi's tools, and those carry nothing out.
			permissionMode: "dontAsk",
			includePartialMessages: true,
			verbatimPrompts: true,
			persistSession: keep || resume !== undefined,
			...(resume === undefined ? {} : { resume: resume.id }),
			...(resume?.copy ? { forkSession: true } : {}),
			...(resume?.at === undefined ? {} : { resumeSessionAt: resume.at }),
		};
		this.#query = place.ask({ prompt: this.#mouth, options });
		this.#ended = this.#listen();
	}

	/** What `items` add to what it has, where it can go on with them. */
	more(asked: Asked, items: readonly Item[]): readonly Item[] | undefined {
		if (this.#over || this.#step !== undefined || JSON.stringify(asked) !== JSON.stringify(this.asked))
			return undefined;
		if (items.length <= this.known.length || !this.known.every(({ key }, at) => items[at]?.key === key))
			return undefined;
		const more = items.slice(this.known.length);
		const results = more.flatMap((item) => (item.role === "result" ? [item.content.tool_use_id] : []));
		if (more.some(({ role }) => role === "assistant") || results.length !== this.#calls.length) return undefined;
		return this.#calls.every((id) => results.includes(id)) ? more : undefined;
	}

	/** Tells Claude `items` and hears its answer, `on` each part of it, until `signal`. */
	async step(
		items: readonly Item[],
		tools: readonly Tool[],
		on: (event: Event) => boolean,
		signal: AbortSignal | undefined,
	): Promise<void> {
		await this.#resting;
		const stop = () => this.close(true);
		signal?.addEventListener("abort", stop, { once: true });
		try {
			signal?.throwIfAborted();
			if (this.#over) throw this.#broken();
			await Promise.race([this.#tools.offer(tools), this.#ended]);
			const answered = new Promise<void>((resolve, reject) => {
				const end = (trouble?: unknown) => {
					this.#step = undefined;
					if (trouble === undefined) resolve();
					else reject(trouble);
				};
				this.#step = { on, end };
			});
			// Heard below, once it is told.
			answered.catch(() => {});
			this.#calls = [];
			this.#resting = new Promise((resolve) => {
				this.#rest = resolve;
			});
			await this.#tell(items);
			await answered;
		} finally {
			signal?.removeEventListener("abort", stop);
		}
	}

	/** Claude answered with `item`, making `calls`. */
	answered(key: string, calls: readonly string[]): void {
		this.known.push({ key, mark: this.#answered });
		this.#calls = calls;
		// With calls waiting Claude Code's turn goes on; else it ends in a moment, and says so.
		if (calls.length > 0) this.#rest();
	}

	/** Ends it: `now`, also in the middle of an answer nobody waits for. */
	close(now = false): void {
		if (this.#over) return;
		this.#over = true;
		// Told to end while Claude waits for a call, Claude Code would tell it that the call broke off, and have it go on.
		if (this.#calls.length > 0 && this.#step === undefined) this.#programs.kill(this.#program);
		else if (now) this.#programs.stop(this.#program);
		this.#mouth.shut();
		this.#query.close();
		this.#finish(this.#broken());
	}

	/** Once nothing of it runs any more. */
	get ended(): Promise<void> {
		return this.#ended;
	}

	get over(): boolean {
		return this.#over;
	}

	async #tell(items: readonly Item[]): Promise<void> {
		const results = items.flatMap((item) => (item.role === "result" ? [item.content] : []));
		const said = items.flatMap((item) =>
			item.role === "user" && !(item.note && results.length > 0) ? item.content : [],
		);
		const notes = items.flatMap((item) => (item.role === "user" && item.note ? item.content : []));
		const uuid = randomUUID();
		for (const item of items)
			this.known.push({ key: item.key, mark: item.role === "user" && results.length === 0 ? uuid : null });
		// Said while calls wait, it reaches Claude with their results: before them, so it isn't late.
		if (said.length > 0 || results.length === 0)
			await this.#mouth.say(spoken(said.length === 0 ? [GO_ON] : said, uuid));
		for (const [at, result] of results.entries()) {
			const last = at === results.length - 1;
			// What Pi says itself isn't the person's: it stands with the results.
			this.#tools.give(last ? ({ ...result, content: [...result.content, ...notes] } satisfies Result) : result);
		}
	}

	async #listen(): Promise<void> {
		try {
			for await (const message of this.#query) this.#hear(message);
			this.#finish(this.#broken());
		} catch (error) {
			this.#finish(this.#complaint === "" ? error : this.#broken());
		} finally {
			this.#over = true;
			this.#rest();
		}
	}

	#hear(message: SDKMessage): void {
		if ("session_id" in message && typeof message.session_id === "string") this.id = message.session_id;
		switch (message.type) {
			case "stream_event":
				this.#stream(message.event);
				return;
			case "assistant":
				if (message.error !== undefined) {
					const text = message.message.content.map((part) => (part.type === "text" ? part.text : "")).join("");
					this.#finish(troubleOf(message.error, text, this.#limit, Date.now()));
					// It has a message of its own in the conversation now that Pi doesn't.
					this.close();
				} else this.#answered = message.uuid;
				return;
			case "user":
				if (Array.isArray(message.message.content) && message.message.content[0]?.type === "tool_result")
					this.#resulted = message.uuid ?? null;
				return;
			case "rate_limit_event":
				this.#limit = message.rate_limit_info;
				return;
			case "result":
				this.#rest();
				if (message.is_error) this.#finish(this.#broken());
				return;
		}
	}

	#stream(event: Event): void {
		if (this.#step === undefined) {
			// Claude Code went on without Pi: it isn't where Pi is any more.
			if (event.type === "message_start") this.close(true);
			return;
		}
		if (event.type === "message_start") this.#place();
		try {
			if (this.#step.on(event)) this.#finish();
		} catch (error) {
			this.#finish(error);
			this.close(true);
		}
	}

	/** The results are in Claude Code's session now: the last one stands for all, the others came before it. */
	#place(): void {
		if (this.#resulted === null) return;
		const { length } = this.known;
		let at = length - 1;
		while (at >= 0 && this.known[at]?.mark === null) at--;
		for (let next = at + 1; next < length; next++) {
			const { key } = this.known[next] as Known;
			this.known[next] = { key, mark: this.#resulted };
		}
		this.#resulted = null;
	}

	#finish(trouble?: unknown): void {
		this.#step?.end(trouble);
	}

	#broken(): Trouble {
		const complaint = this.#complaint.trim();
		return new Trouble(complaint === "" ? "Claude Code ended without an answer." : `Claude Code ended: ${complaint}`);
	}
}
