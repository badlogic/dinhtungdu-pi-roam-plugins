// How a quiet run ends when it has nothing to say: its agent calls a tool, and the run is over after that step, without
// an answer. A session is unread by its answers alone, so it stays as it was, for everyone and with nothing to take
// back. Every doubt ends in an answer as usual: a run that isn't a quiet automation's, a person who wrote meanwhile, a
// step in which anything failed.
import { CompactionEntry, invalid, lit, obj, ResetEntry, sessionOf } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	type AfterToolsDecision,
	type ConversationId,
	type Cursor,
	chord,
	defineDoc,
	defineExtension,
	defineTask,
	type EntryId,
	type EntryRecord,
	GenerationTask,
	hook,
	hookTask,
	LiveDoc,
	type Tx,
} from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, type SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { type AutomationId, Beside } from "./contract.ts";
import { automationsPlugin } from "./plugin.ts";
import { quietOnes } from "./quiet.ts";
import { NOTHING_NEW } from "./said.ts";

/** The run that said it has nothing new, by its first entry; `null`: none. */
const HushDoc = defineDoc<{ run: EntryId | null }>({
	kind: automationsPlugin.id("hush"),
	version: 1,
	scope: "conversation",
	history: "latest",
	fork: "initial",
	initial: () => ({ run: null }),
	checkpointWhen: () => true,
});

export function nothingNew(here: SessionObjects["here"]) {
	return defineTool({
		name: NOTHING_NEW,
		description:
			"Ends a quiet automation's run that found nothing new for the person: no answer is written, and the chat shows nothing of the run. Only where the run's message says it is quiet, as the last step, and never when something went wrong.",
		parameters: obj({}),
		structuredOutputSchema: obj({ ends: lit("after this step") }),
		scope: "main",
		// The same run says the same thing again.
		replay: "safe",
		execute: async (_args, api, context) => {
			const {
				run,
				runs,
				after = null,
			} = await api.commit(async (tx) => {
				const run = (await tx.doc(LiveDoc, api.conversationId)).run?.first;
				if (run === undefined) return {};
				const runs = quietOnes(await messagesSince(run, api.conversationId, tx));
				return { run, runs, after: runs === undefined ? null : await answerBefore(run, api.conversationId, tx) };
			}, context);
			if (run === undefined || runs === undefined)
				throw invalid("args", "automations: this turn is not a quiet automation's alone: answer as usual");
			const session = sessionOf(here.info.value.workspace);
			const place = { conversation: conversationKey(api.conversationId), entry: run, after };
			const noted = await chord(async (ctx) => {
				const beside = await ctx.get(Beside, { session });
				const all = await Promise.all(
					runs.map(({ thing, id }) => beside.nothingNew({ thing: thing as AutomationId, id, place }, ctx)),
				);
				return all.every((one) => one.noted);
			}, context);
			if (!noted) throw invalid("args", "automations: this automation is not quiet any more: answer as usual");
			await api.commit(async (tx) => {
				(await tx.doc(HushDoc, api.conversationId)).run = run;
			}, context);
			return answered({ ends: "after this step" as const });
		},
	});
}

/** Every message that `first` and what came after it hold, whoever sent it: summaries Pi wrote itself are none. */
async function messagesSince(first: EntryId, conversationId: ConversationId, tx: Tx): Promise<readonly EntryRecord[]> {
	const said: EntryRecord[] = [];
	let cursor: Cursor | undefined;
	do {
		const page = await tx.scanEntries({ conversationId, minEntryId: first, order: "ascending" }, 100, cursor);
		for (const entry of page.items)
			if (entry.model?.[0]?.role === "user" && !CompactionEntry.is(entry) && !ResetEntry.is(entry)) said.push(entry);
		cursor = page.next;
	} while (cursor !== undefined);
	return said;
}

/** The last answer before `first`. A quiet run with nothing new has none, so it is what the chat shows last. */
async function answerBefore(first: EntryId, conversationId: ConversationId, tx: Tx): Promise<EntryId | null> {
	let cursor: Cursor | undefined;
	do {
		const page = await tx.scanEntries({ conversationId, maxEntryId: first, order: "descending" }, 100, cursor);
		for (const { id, model } of page.items) {
			const said = model?.[0];
			if (said?.role !== "assistant" || said.stopReason !== "stop") continue;
			if (said.content.some((part) => part.type === "text" && part.text.trim() !== "")) return id;
		}
		cursor = page.next;
	} while (cursor !== undefined);
	return null;
}

/** Ends the run after the step that said so; one in which something failed goes on, and its agent sees what. */
const Hush = defineTask<{ readonly ends: boolean }, { phase: "done" }, AfterToolsDecision>({
	name: automationsPlugin.id("hush"),
	version: 1,
	initial: () => ({ phase: "done" }),
	phases: {
		done: (task, runtime, context) =>
			runtime.commit(async (tx) => {
				(await tx.doc(HushDoc, runtime.conversationId)).run = null;
				const result = task.input.ends ? { terminate: true as const } : {};
				return { status: "terminal", outcome: { status: "completed", result } };
			}, context),
	},
	abort: (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

export const hushExtension = defineExtension({
	name: automationsPlugin.id("hush"),
	tasks: [Hush],
	hooks: [
		hook(GenerationTask, {
			afterTools: async (_assistant, results, api, context) => {
				const said = (await api.snapshot(HushDoc, api.conversationId, context))?.run ?? null;
				if (said === null) return undefined;
				const run = (await api.snapshot(LiveDoc, api.conversationId, context))?.run?.first;
				const made = await Promise.all(results.map((id) => api.entry(id, context)));
				const well = made.every((entry) => {
					const result = entry?.model?.[0];
					return result?.role === "toolResult" && !result.isError;
				});
				return { tasks: [hookTask(Hush, { ends: said === run && well })] };
			},
		}),
	],
});
