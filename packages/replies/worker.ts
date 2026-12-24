// The replies on a session's worker: asked of a cheap model when a run of the main conversation ends with an
// answer, kept per conversation, and taken away when the next run starts.
import {
	BACKGROUND_CONTEXT,
	contribute,
	defineFacet,
	keyed,
	method,
	nullable,
	obj,
	reportError,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey, conversationKey, inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import {
	admitBySessionAccess,
	defineExtension,
	type EntryId,
	type EntryRecord,
	GenerationTask,
	hook,
	type RunEndApi,
	recordUsage,
	WorkerBusy,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import {
	HarnessPlugins,
	type InterfaceHeld,
	SessionHarness,
	SessionSettings,
	thingHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import { INSTRUCTIONS, QUOTED_MAX, quoted, repliesIn, type Turn } from "./ask.ts";
import { type Callable, cheapModel } from "./cheap.ts";
import { Replies, Suggested } from "./contract.ts";
import { repliesPlugin } from "./plugin.ts";

/** How long the model may take: later, the person has moved on. */
const TIMEOUT = 60_000;
/** How many entries one read takes, and how many are read at most: tool calls and results are entries too. */
const PAGE = 100;
const ENTRIES_MAX = 2_000;

const Kept = obj({ suggested: nullable(Suggested) });

const KeptReplies = repliesPlugin.document("kept", {
	schema: Kept,
	version: 1,
	keyed: true,
	persist: true,
	initial: () => ({ suggested: null }),
	// A small value written whole: only the latest is kept.
	checkpointWhen: () => true,
});

/** Each conversation's replies and their one write. This plugin's only: it checks no caller. */
const Store = repliesPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		kept: keyed(Kept),
		put: method(obj({ conversation: ConversationKey, suggested: nullable(Suggested) })),
	},
});

export default defineFacet((host) => {
	host.serve(Store, (_params, self) => {
		const kept = self.document(KeptReplies);
		return {
			kept,
			put: ({ conversation, suggested }, ctx) =>
				self.tx(async (tx) => {
					(await tx.draft(kept, conversation)).suggested = suggested;
					return null;
				}, ctx),
		};
	});
	host.serve(
		Replies,
		({ conversation }, _principal, _admitted, self) => {
			const kept = self.get(Store, {}).kept.at(conversation);
			return { suggested: () => self.derive([kept], ([now]) => now.suggested) };
		},
		{ admit: admitBySessionAccess(Replies) },
	);
	contribute(host, repliesPlugin.id("asking"), (self) => {
		const store = self.get(Store, {});
		const harness = self.registry(SessionHarness);
		const settings = self.registry(SessionSettings);
		const runtime = self.registry(WorkerRuntime);
		const code = self.registry(ModelProviderCode);
		let held: readonly InterfaceHeld<typeof ModelProvider>[] = [];
		thingHarness(self, ModelProvider, (things) => {
			held = things;
			return {};
		});
		const busy = self.writable(0);
		self.contribute(WorkerBusy, busy);
		/** The request under way, by conversation: the next run aborts it. */
		const asking = new Map<ConversationKey, AbortController>();
		/** The writes in the order they were asked for. */
		let writes: Promise<unknown> = Promise.resolve();
		const put = (conversation: ConversationKey, suggested: Suggested | null) => {
			writes = writes
				.then(async () => {
					// Every request of a run takes the replies away: only the first finds any.
					const now = await store.kept.get(conversation, BACKGROUND_CONTEXT);
					if (suggested === null && !now?.suggested) return;
					await store.put({ conversation, suggested }, BACKGROUND_CONTEXT);
				})
				.catch((error: unknown) => reportError("replies: keeping the replies", error, BACKGROUND_CONTEXT));
		};
		self.open(
			async () => asking,
			(open) => {
				for (const controller of open.values()) controller.abort();
			},
		);

		const ask = async (conversation: ConversationKey, answer: EntryId, api: RunEndApi) => {
			const durable = harness.value?.durable;
			if (durable === undefined) return;
			const controller = new AbortController();
			asking.get(conversation)?.abort();
			asking.set(conversation, controller);
			busy.set(busy.value + 1);
			const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(TIMEOUT)]);
			const context = withAbortSignal(signal, BACKGROUND_CONTEXT);
			try {
				const turns = await turnsUpTo(api, answer, context);
				const chosen = (await (await durable.conversation(api.conversationId, context))?.agent(context))?.model;
				if (!chosen || turns.at(-1)?.by !== "agent") return;
				const { session, host: worker } = runtime.value;
				const own = api.models.getModel(chosen.provider, chosen.modelId);
				const asked: Callable | undefined =
					(await cheapModel(
						{ session, host: worker, held, code: (kind) => code.value.get(kind)?.value },
						chosen.provider,
						chosen.modelId,
						context,
					)) ??
					(own && { models: api.models, model: own });
				if (asked === undefined) return;
				const { models, model } = asked;
				const message = await models.completeSimple(
					model,
					{
						systemPrompt: INSTRUCTIONS,
						messages: [{ role: "user", content: quoted(turns), timestamp: Date.now() }],
					},
					// Asked once: nothing would read a cache entry.
					{ signal, cacheRetention: "none" },
				);
				// What it cost counts whatever came of it.
				await durable.commit(
					(tx) => recordUsage(tx, api.conversationId, "models", `${model.provider}/${model.id}`, message.usage),
					BACKGROUND_CONTEXT,
				);
				if (controller.signal.aborted) return;
				if (message.stopReason !== "stop")
					throw new Error(message.errorMessage ?? `the model ended with ${message.stopReason}`);
				const replies = repliesIn(textOf(message.content));
				if (replies === undefined) throw new Error("the model answered no list");
				if (replies.length > 0) put(conversation, { answer, replies });
			} catch (error) {
				if (!controller.signal.aborted) reportError("replies: asking for replies", error, BACKGROUND_CONTEXT);
			} finally {
				if (asking.get(conversation) === controller) asking.delete(conversation);
				busy.set(busy.value - 1);
			}
		};

		self.contribute(HarnessPlugins, [
			defineExtension({
				name: repliesPlugin.id("asking"),
				hooks: [
					hook(GenerationTask, {
						beforeRequest: (_request, api) => {
							const conversation = conversationKey(api.conversationId);
							asking.get(conversation)?.abort();
							put(conversation, null);
							return undefined;
						},
						onRunEnd: (end, api) => {
							const conversation = conversationKey(api.conversationId);
							const now = settings.value;
							// People answer the main conversation; a subagent's report goes to the main agent.
							if (end.kind !== "answered" || end.reason !== "answer" || end.cut !== undefined) return;
							if (!now?.known || now.ended || now.main !== conversation) return;
							void ask(conversation, end.answer, api);
						},
					}),
				],
			}),
		]);
	});
});

/** What people said and the agent finally answered, up to entry `last`, oldest first: as much as a request quotes. */
async function turnsUpTo(api: RunEndApi, last: EntryId, context: typeof BACKGROUND_CONTEXT): Promise<Turn[]> {
	const turns: Turn[] = [];
	let length = 0;
	let read = 0;
	let cursor: Parameters<RunEndApi["entries"]>[2];
	do {
		const page = await api.entries({ maxEntryId: last, order: "descending" }, PAGE, cursor, context);
		for (const entry of page.items) {
			const turn = turnOf(entry);
			if (turn === undefined) continue;
			turns.push(turn);
			length += turn.text.length;
		}
		read += page.items.length;
		cursor = page.next;
	} while (cursor !== undefined && length < QUOTED_MAX && read < ENTRIES_MAX);
	return turns.reverse();
}

/** The turn `entry` is: a person's message, or an answer that called no tool. */
function turnOf(entry: EntryRecord): Turn | undefined {
	const message = entry.model?.[0];
	if (message?.role === "assistant") {
		if (message.content.some((part) => part.type === "toolCall")) return undefined;
		const text = textOf(message.content);
		return text === "" ? undefined : { by: "agent", text };
	}
	if (message?.role !== "user" || inputAuthor(entry)?.kind !== "person" || typeof message.content === "string")
		return undefined;
	const text = textOf(saidParts(message.content, entry));
	return text === "" ? undefined : { by: "user", text };
}

/** The words of a message's parts. */
function textOf(parts: readonly { readonly type: string; readonly text?: string }[]): string {
	return parts
		.map((part) => (part.type === "text" ? (part.text ?? "") : ""))
		.join("")
		.trim();
}
