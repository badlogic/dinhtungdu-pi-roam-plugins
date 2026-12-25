// How an agent's run ends without an answer: a tool of the plugin's asks for it, and the run is over after that step. A
// session is unread by its answers alone, so it stays as it was, for everyone and with nothing to take back. Every doubt
// ends in an answer as usual: whether a run may end so is the plugin's to say, of every message it was asked by, and one
// in which a step failed goes on, its agent seeing what. Kept with the conversation and bound to the run, so it holds over
// a restart and never ends another.
// The same file in packages/automations, packages/tasks: a plugin's build takes nothing from a folder beside it, and a
// test in each holds them to each other.
import { CompactionEntry, type Context, type plugin, ResetEntry } from "@earendil-works/pi-roam/v1";
import {
	type AfterToolsDecision,
	type ConversationId,
	type Cursor,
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

/** What a tool has of the conversation it was called in. */
type Here = {
	readonly conversationId: ConversationId;
	readonly commit: <T>(work: (tx: Tx) => Promise<T>, context: Context) => Promise<T>;
};

export function hushOf(named: ReturnType<typeof plugin>) {
	/** The run that is to end unsaid, by its first entry; `null`: none. */
	const HushDoc = defineDoc<{ run: EntryId | null }>({
		kind: named.id("hush"),
		version: 1,
		scope: "conversation",
		history: "latest",
		fork: "initial",
		initial: () => ({ run: null }),
		checkpointWhen: () => true,
	});
	/** Ends the run after the step that asked for it, or lets it go on. `null` is what a version before gave to end it. */
	const Hush = defineTask<{ readonly ends: boolean } | null, { phase: "done" }, AfterToolsDecision>({
		name: named.id("hush"),
		version: 1,
		initial: () => ({ phase: "done" }),
		phases: {
			done: (task, runtime, context) =>
				runtime.commit(async (tx) => {
					(await tx.doc(HushDoc, runtime.conversationId)).run = null;
					const result = task.input?.ends === false ? {} : { terminate: true as const };
					return { status: "terminal", outcome: { status: "completed", result } };
				}, context),
		},
		abort: (_task, runtime, context) =>
			runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
	});
	return {
		/**
		 * The run under way, by its first entry, and what `may` makes of every message it was asked by, whoever sent them:
		 * `undefined` where it may not end unsaid.
		 */
		asked: <T>(
			{ conversationId, commit }: Here,
			may: (messages: readonly EntryRecord[]) => T | undefined,
			context: Context,
		): Promise<{ readonly run: EntryId; readonly says: T } | undefined> =>
			commit(async (tx) => {
				const run = (await tx.doc(LiveDoc, conversationId)).run?.first;
				const says = run === undefined ? undefined : may(await messagesSince(run, conversationId, tx));
				return run === undefined || says === undefined ? undefined : { run, says };
			}, context),
		/** Has `run` end after the step under way. */
		end: ({ conversationId, commit }: Here, run: EntryId, context: Context): Promise<void> =>
			commit(async (tx) => {
				(await tx.doc(HushDoc, conversationId)).run = run;
			}, context),
		/** What does it, for the plugin to contribute. */
		extension: defineExtension({
			name: named.id("hush"),
			tasks: [Hush],
			hooks: [
				hook(GenerationTask, {
					afterTools: async (_assistant, results, api, context) => {
						const asked = (await api.snapshot(HushDoc, api.conversationId, context))?.run ?? null;
						if (asked === null) return undefined;
						const run = (await api.snapshot(LiveDoc, api.conversationId, context))?.run?.first;
						const made = await Promise.all(results.map((id) => api.entry(id, context)));
						const well = made.every((entry) => {
							const result = entry?.model?.[0];
							return result?.role === "toolResult" && !result.isError;
						});
						return { tasks: [hookTask(Hush, { ends: asked === run && well })] };
					},
				}),
			],
		}),
	};
}

/** Every message that `first` and what came after it hold: summaries Pi wrote itself are none. */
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
