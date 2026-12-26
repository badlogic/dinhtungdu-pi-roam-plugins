// Serves `bench.ts` on a session's worker.
import {
	allow,
	type Context,
	constant,
	contribute,
	deny,
	type FacetHost,
	type PiRoamPrincipal,
	until,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationId, conversationKey, inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import {
	type ConversationId,
	defineExtension,
	defineTask,
	recordUsage,
	UsageDoc,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import {
	HarnessPlugins,
	type InterfaceHeld,
	type OpenHarness,
	SessionHarness,
	SessionSettings,
	thingHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import { Bench } from "./bench.ts";
import { JUDGE, judgedIn, judging, wishOf } from "./brief.ts";
import { cheapModel } from "./cheap.ts";
import { type Tried, TriedEntry } from "./contract.ts";
import { checksPlugin } from "./plugin.ts";
import { PROVER } from "./tools.ts";
import { type Turn, textOf, turnOf } from "./turns.ts";

/** How long the cheap model may take (ms), and how much it reads for each word it writes. */
const PATIENCE = 90_000;
const IN_PER_OUT = 40;
/** How much of the talk is read: entries, and letters of it from which on no more is quoted. */
const PAGE = 100;
const ENTRIES_MAX = 2_000;
const ASKED_MAX = 8_000;

/**
 * What the conversation of an agent belongs to: a task in the background of the main one, so that a Stop there doesn't
 * reach it. It is done at once, and stays while the conversation has work.
 */
const Anchor = defineTask<null, { phase: "done" }, null>({
	name: checksPlugin.id("anchor"),
	version: 1,
	initial: () => ({ phase: "done" }),
	phases: {
		done: (_task, runtime, context) =>
			runtime.commit(() => ({ status: "terminal", outcome: { status: "completed", result: null } }), context),
	},
	abort: (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

export function serveBench(host: FacetHost<PiRoamPrincipal>): void {
	/** The model providers the session's agents hold. */
	let held: readonly InterfaceHeld<typeof ModelProvider>[] = [];
	contribute(host, checksPlugin.id("bench-kept"), (self) => {
		thingHarness(self, ModelProvider, (things) => {
			held = things;
			return {};
		});
		self.contribute(HarnessPlugins, [defineExtension({ name: checksPlugin.id("bench-kept"), tasks: [Anchor] })]);
	});
	host.serve(
		Bench,
		(_params, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const settings = self.registry(SessionSettings);
			const runtime = self.registry(WorkerRuntime);
			const code = self.registry(ModelProviderCode);
			const opened = async (
				ctx: Context,
			): Promise<{ readonly open: OpenHarness; readonly main: ConversationId }> => {
				const open = await until(harness, (value) => value !== undefined, ctx);
				const known = await until(settings, (value) => value?.known === true || value?.ended === true, ctx);
				if (open === undefined || known?.known !== true || open.closing)
					throw new Error("checks: this session's work ended");
				return { open, main: conversationId(known.main) };
			};
			/** What was said to the agent for its work, and what it answered last. */
			const talk = async ({ open, main }: Awaited<ReturnType<typeof opened>>, context: Context) => {
				const conversation = await open.durable.conversation(main, context);
				if (conversation === undefined) throw new Error("checks: this session has no conversation");
				const asked: string[] = [];
				let answer = "";
				let read = 0;
				let cursor: Parameters<typeof conversation.entries>[2];
				do {
					const page = await conversation.entries({ order: "descending" }, PAGE, cursor, context);
					for (const entry of page.items) {
						const by = inputAuthor(entry);
						// What this plugin said itself is no wish of anyone's.
						if (by?.kind === "plugin" && by.plugin === checksPlugin.name) continue;
						const turn: Turn | undefined = turnOf(entry, "anyone");
						if (turn?.by === "agent") answer ||= turn.text;
						else if (turn !== undefined) asked.push(wishOf(turn.text));
					}
					read += page.items.length;
					cursor = page.next;
				} while (cursor !== undefined && read < ENTRIES_MAX && asked.join("").length < ASKED_MAX);
				return { asked: asked.reverse().join("\n\n---\n\n"), answer };
			};
			return {
				judge: async (change, ctx) => {
					const at = await opened(ctx);
					const { durable } = at.open;
					const { asked, answer } = await talk(at, ctx);
					const chosen = (await (await durable.conversation(at.main, ctx))?.agent(ctx))?.model;
					if (!chosen) return null;
					const { session, host: worker } = runtime.value;
					const found = await cheapModel(
						{ session, host: worker, held, code: (kind) => code.value.get(kind)?.value },
						{ provider: chosen.provider, own: chosen.modelId, inPerOut: IN_PER_OUT, orOwn: true },
						ctx,
					);
					if (found === undefined) return null;
					const { models, model } = found;
					const signal = AbortSignal.any([
						AbortSignal.timeout(PATIENCE),
						...(ctx.abortSignal ? [ctx.abortSignal] : []),
					]);
					const context = withAbortSignal(signal, ctx);
					// Once more where it answered in no form that can be read.
					for (let tries = 0; tries < 2; tries++) {
						const message = await models.completeSimple(
							model,
							{
								systemPrompt: JUDGE,
								messages: [
									{ role: "user", content: judging({ ...change, asked, answer }), timestamp: Date.now() },
								],
							},
							{ signal, cacheRetention: "none" },
						);
						await durable.commit(
							(tx) => recordUsage(tx, at.main, "models", `${model.provider}/${model.id}`, message.usage),
							context,
						);
						if (message.stopReason !== "stop" && message.stopReason !== "length")
							throw new Error(message.errorMessage ?? `The model ended with ${message.stopReason}.`);
						const judged = judgedIn(textOf(message.content));
						if (judged !== undefined) return judged;
					}
					throw new Error("The model answered nothing that can be read.");
				},
				asked: async (_args, ctx) => ({ text: (await talk(await opened(ctx), ctx)).asked }),
				open: async (_args, ctx) => {
					const { open, main } = await opened(ctx);
					await open.ready(ctx);
					const made = await open.durable.commit(async (tx) => {
						const taskId = await tx.createTask(Anchor, null, {
							ownership: { kind: "conversation" },
							conversationId: main,
							background: true,
						});
						return tx.createConversation({ ownership: { kind: "task", taskId } });
					}, ctx);
					return { conversation: conversationKey(made.id) };
				},
				tell: async ({ conversation, name, id, text }, ctx) => {
					const { open } = await opened(ctx);
					// Not before what it was given holds: its tools above all.
					await until(
						settings,
						(now) => now?.known === true && now.conversations.get(conversation)?.name === name,
						ctx,
					);
					const author = { kind: "plugin", plugin: checksPlugin.name, name: PROVER } as const;
					await open.submit(conversation, { text, author, requestId: id }, ctx);
					return null;
				},
				close: async ({ conversation }, ctx) => {
					const { open, main } = await opened(ctx);
					await moved(open, conversation, main, ctx);
					return null;
				},
				write: async ({ id, data }, ctx) => {
					const { open, main } = await opened(ctx);
					// Even what is only shown can set Durable's scheduler going.
					await open.ready(ctx);
					const conversation = await open.durable.conversation(main, ctx);
					await conversation?.commit(async (tx) => {
						if ((await tx.submissionByRequest(main, id)) !== undefined) return;
						await conversation.admit(tx, {
							type: "write",
							requestId: id,
							entry: { kind: TriedEntry.kind, data: data as Tried },
						});
					}, ctx);
					return null;
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "server" ? allow({}) : deny("checks: the server alone asks this")),
		},
	);
}

/** Pi's figures under the message field are the main conversation's: what the proof cost is moved there, so it counts once. */
async function moved(open: OpenHarness, from: ConversationKey, to: ConversationId, context: Context): Promise<void> {
	await open.durable.commit(async (tx) => {
		const spent = await tx.doc(UsageDoc, conversationId(from));
		for (const bucket of ["models", "tools"] as const)
			for (const [key, usage] of Object.entries(spent[bucket])) {
				await recordUsage(
					tx,
					to,
					bucket,
					key,
					JSON.parse(JSON.stringify(usage)) as Parameters<typeof recordUsage>[4],
				);
				delete spent[bucket][key];
			}
	}, context);
}
