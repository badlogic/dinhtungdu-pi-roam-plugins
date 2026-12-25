// The work of making a tour: one durable task of the conversation, so it goes on with every page closed and is taken up
// again after a restart. It reads the change as the session's agents, asks the session's own model once, counts what
// that cost, and keeps steps that name every file.
import { BACKGROUND_CONTEXT, type Context, type Reference, reportError } from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationId, conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { Vcs } from "@earendil-works/pi-roam/v1/vcs";
import { defineTask, recordUsage, type TaskRuntime, type WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import type { OpenHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { INSTRUCTIONS, isTold, material, PATCH_KEPT, roomOf } from "./ask.ts";
import type { Problem, Tour } from "./contract.ts";
import { tourPlugin } from "./plugin.ts";
import { type Change, changeAt, eachContent, markOf } from "./read.ts";
import { covered, stepsIn } from "./rules.ts";
import type { Store } from "./store.ts";

/** How long the model may take. */
const TIMEOUT = 5 * 60_000;

/** What the task needs of the worker, read at each use. */
export type Worker = {
	readonly runtime: () => Pick<WorkerRuntime, "session" | "host">;
	/** The harness once it is there: a worker begun a moment ago has none yet. */
	readonly harness: (context: Context) => Promise<OpenHarness>;
	readonly store: Reference<typeof Store>;
};

type State = { phase: "make" };
type Runtime = TaskRuntime<null, State, null, object>;

/** Why no tour came of it, in the page's words. */
class NoTour extends Error {
	readonly problem: Problem;
	constructor(kind: Problem["kind"]) {
		super(kind);
		this.problem = { kind, why: "" };
	}
}

export function maker(worker: Worker) {
	const ended = { status: "terminal", outcome: { status: "completed", result: null } } as const;
	return defineTask<null, State, null>({
		name: tourPlugin.id("maker"),
		version: 1,
		initial: () => ({ phase: "make" }),
		phases: {
			make: async (_task, runtime, context) => {
				const conversation = conversationKey(runtime.conversationId);
				try {
					await worker.store.done(
						{ conversation, ...(await made(worker, runtime, conversation, context)) },
						context,
					);
				} catch (error) {
					// The worker is stopping: the next one takes the task up again.
					if (runtime.signal.aborted) throw error;
					if (!(error instanceof NoTour)) reportError("tour: making a tour", error, BACKGROUND_CONTEXT);
					const problem =
						error instanceof NoTour ? error.problem : ({ kind: "failed", why: wordsOf(error) } as const);
					await worker.store.failed({ conversation, problem }, context);
				}
				await runtime.commit(() => ended, context);
			},
		},
		abort: async (_task, runtime, context) => {
			await worker.store.failed({ conversation: conversationKey(runtime.conversationId), problem: null }, context);
			await runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context);
		},
	});
}

async function made(
	worker: Worker,
	runtime: Runtime,
	conversation: ConversationKey,
	context: Context,
): Promise<{ readonly tour: Tour; readonly marks: Record<string, string> }> {
	const at = Date.now();
	const patches = new Map<string, string>();
	const read = await marksNow(worker, conversation, context, (path, text) => patches.set(path, text));
	if (read === undefined) throw new NoTour("noChange");
	const { change, marks } = read;
	const steps = covered(await proposed(runtime, change, patches, context), change.entries);
	// Not one file it named is in the change: that is no tour.
	if (steps.every(({ rest }) => rest)) throw new NoTour("noSteps");
	return { tour: { root: change.root, at, steps }, marks: Object.fromEntries(marks) };
}

/** The steps the session's own model answers. */
async function proposed(runtime: Runtime, change: Change, patches: ReadonlyMap<string, string>, context: Context) {
	const chosen = (await runtime.agent(context)).model;
	const model = chosen && runtime.models.getModel(chosen.provider, chosen.modelId);
	if (!model) throw new NoTour("noModel");
	const content = material(change, patches, roomOf(model.contextWindow));
	const message = await runtime.models.completeSimple(
		model,
		{ systemPrompt: INSTRUCTIONS, messages: [{ role: "user", content, timestamp: Date.now() }] },
		// Asked once: nothing would read a cache entry.
		{ signal: AbortSignal.any([runtime.signal, AbortSignal.timeout(TIMEOUT)]), cacheRetention: "none" },
	);
	// What it cost counts whatever came of it.
	await runtime.commit(async (tx) => {
		await recordUsage(tx, runtime.conversationId, "models", `${model.provider}/${model.id}`, message.usage);
		return undefined;
	}, context);
	if (message.stopReason !== "stop")
		throw new Error(message.errorMessage ?? `the model ended with ${message.stopReason}`);
	const steps = stepsIn(message.content.map((part) => (part.type === "text" ? part.text : "")).join(""));
	if (steps === undefined) throw new NoTour("noSteps");
	return steps;
}

/** The conversation's change with a mark of each file; `told` gets the patches worth asking about. */
export async function marksNow(
	{ runtime, harness }: Worker,
	conversation: ConversationKey,
	context: Context,
	told?: (path: string, patch: string) => void,
): Promise<{ readonly change: Change; readonly marks: ReadonlyMap<string, string> } | undefined> {
	const open = await harness(context);
	// Where the conversation works is known then, and so are the models.
	await open.ready(context);
	const location = await open.location(conversation, context);
	if (location === undefined) return undefined;
	const { session, host } = runtime();
	return host.root(async (ctx) => {
		const review = await ctx.get(Vcs, { session });
		const change = await changeAt(review, location, ctx);
		if (change === undefined) return undefined;
		const marks = new Map<string, string>();
		await eachContent(
			review,
			location,
			change,
			async (entry, content) => {
				if (told !== undefined && isTold(entry)) told(entry.path, content.slice(0, PATCH_KEPT));
				marks.set(entry.path, await markOf(entry, content));
			},
			ctx,
		);
		return { change, marks };
	}, context);
}

/** Has a tour made of what `conversation` works on, unless one is on its way. It needs nobody to wait for it. */
export async function begin(worker: Worker, conversation: ConversationKey): Promise<void> {
	const open = await worker.harness(BACKGROUND_CONTEXT);
	await open.ready(BACKGROUND_CONTEXT);
	const { begun } = await worker.store.begin({ conversation }, BACKGROUND_CONTEXT);
	if (!begun) return;
	try {
		await open.durable.commit(
			(tx) =>
				tx.createTask(maker(worker), null, {
					ownership: { kind: "conversation" },
					conversationId: conversationId(conversation),
					// Not the agent's work: its Stop leaves it alone, and nothing waits for it.
					background: true,
				}),
			BACKGROUND_CONTEXT,
		);
		open.durable.resume();
	} catch (error) {
		await worker.store.failed({ conversation, problem: { kind: "failed", why: wordsOf(error) } }, BACKGROUND_CONTEXT);
		throw error;
	}
}

const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 500);
