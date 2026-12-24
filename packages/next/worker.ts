// The choice on a session's worker: a cheap model reads the end of the conversation and what the page shows, and names
// the thing to press next. Asked by the page, so nothing is spent on a session nobody looks at.
import {
	BACKGROUND_CONTEXT,
	type Context,
	contribute,
	defineFacet,
	reportError,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { conversationId, inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import {
	admitBySessionAccess,
	type Conversation,
	type EntryRecord,
	LiveDoc,
	recordUsage,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import { type InterfaceHeld, SessionHarness, thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import { INSTRUCTIONS, pickedIn, quoted, TURNS_MAX, type Turn } from "./ask.ts";
import { cheapModel } from "./cheap.ts";
import { type Action, Next } from "./contract.ts";
import { nextPlugin } from "./plugin.ts";

/** How long the model may take: later, the person has moved on. */
const TIMEOUT = 20_000;
/** How many entries are read at most: tool calls and results are entries too. */
const PAGE = 100;
const PAGES_MAX = 5;
/** How many choices are kept, so another look at the same page asks nothing. */
const KEPT_MAX = 50;

type Held = readonly InterfaceHeld<typeof ModelProvider>[];

export default defineFacet((host) => {
	let held: Held = [];
	const kept = new Map<string, number | null>();
	contribute(host, nextPlugin.id("providers"), (self) => {
		thingHarness(self, ModelProvider, (things) => {
			held = things;
			return {};
		});
	});
	host.serve(
		Next,
		({ conversation: key }, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const runtime = self.registry(WorkerRuntime);
			const code = self.registry(ModelProviderCode);

			const ask = async (
				conversation: Conversation,
				turns: Turn[],
				actions: readonly Action[],
				context: Context,
			) => {
				const chosen = (await conversation.agent(context)).model;
				if (!chosen) return null;
				const { session, host: worker } = runtime.value;
				const asked = await cheapModel(
					{ session, host: worker, held, code: (kind) => code.value.get(kind)?.value },
					chosen.provider,
					chosen.modelId,
					context,
				);
				if (asked === undefined) return null;
				const { models, model } = asked;
				const content = quoted(turns, actions);
				const message = await models.completeSimple(
					model,
					{ systemPrompt: INSTRUCTIONS, messages: [{ role: "user", content, timestamp: Date.now() }] },
					// Asked once: nothing would read a cache entry.
					{ signal: context.abortSignal, cacheRetention: "none" },
				);
				// What it cost counts whatever came of it.
				await harness.value?.durable.commit(
					(tx) => recordUsage(tx, conversation.id, "models", `${model.provider}/${model.id}`, message.usage),
					BACKGROUND_CONTEXT,
				);
				if (message.stopReason !== "stop")
					throw new Error(message.errorMessage ?? `the model ended with ${message.stopReason}`);
				const at = pickedIn(textOf(message.content), actions);
				if (at === undefined) throw new Error("the model named nothing to press");
				return at;
			};

			return {
				pick: async ({ actions }, ctx) => {
					const durable = harness.value?.durable;
					const conversation = await durable?.conversation(conversationId(key), ctx);
					if (durable === undefined || conversation === undefined) return { kind: "working" };
					const live = await durable.snapshot(LiveDoc, conversation.id, ctx);
					if (live?.run !== undefined) return { kind: "working" };
					const { turns, last } = await turnsOf(conversation, ctx);
					if (turns.at(-1)?.by !== "agent") return { kind: "picked", at: null };
					const same = JSON.stringify([key, last, actions]);
					const known = kept.get(same);
					if (known !== undefined) return { kind: "picked", at: known };
					try {
						const signal = AbortSignal.timeout(TIMEOUT);
						const at = await ask(conversation, turns, actions, withAbortSignal(signal, BACKGROUND_CONTEXT));
						kept.set(same, at);
						if (kept.size > KEPT_MAX) kept.delete(kept.keys().next().value as string);
						return { kind: "picked", at };
					} catch (error) {
						// The page works as well without an arrow.
						reportError("next: choosing the next step", error, BACKGROUND_CONTEXT);
						return { kind: "picked", at: null };
					}
				},
			};
		},
		{ admit: admitBySessionAccess(Next) },
	);
});

/** The last turns of `conversation`, oldest first, and its newest entry. */
async function turnsOf(conversation: Conversation, context: Context): Promise<{ turns: Turn[]; last: number }> {
	const turns: Turn[] = [];
	let last = 0;
	let cursor: Parameters<Conversation["entries"]>[2];
	for (let read = 0; read < PAGES_MAX; read++) {
		const page = await conversation.entries({ order: "descending" }, PAGE, cursor, context);
		last ||= page.items[0]?.id ?? 0;
		for (const entry of page.items) {
			const turn = turnOf(entry);
			if (turn !== undefined) turns.push(turn);
			if (turns.length > TURNS_MAX) break;
		}
		cursor = page.next;
		if (cursor === undefined || turns.length > TURNS_MAX) break;
	}
	return { turns: turns.reverse(), last };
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
