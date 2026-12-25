// Watches the runs of a session's agents for a sign of life. A tool that hangs is ended alone, and its agent hears why. A
// model that doesn't answer is asked once more; the second time in a row the run ends, and whoever looks after the
// session is told.
import { BACKGROUND_CONTEXT, reportError } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { type Conversation, LiveDoc, type TaskId } from "@earendil-works/pi-roam/v1/worker";
import type { OpenHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { GaveUpEntry } from "./contract.ts";
import { limitsPlugin } from "./plugin.ts";
import { hanging, type LiveState, PATIENCE, type Patience, signOf } from "./silence.ts";

type Id = Parameters<typeof conversationKey>[0];

const LOOK = Number(process.env.LIMITS_LOOK_MS ?? 10_000);
/** For tests: every patience, in ms. */
const INSTEAD = Number(process.env.LIMITS_PATIENCE_MS ?? 0);
const HERE: Patience = INSTEAD > 0 ? { model: INSTEAD, tool: INSTEAD } : PATIENCE;

type Watched = { sign: string; since: number; timer: ReturnType<typeof setInterval>; looking: boolean };

/** How long something may take to end once it is told to (ms). */
const DEAF = INSTEAD > 0 ? INSTEAD : 30_000;

type Given = {
	readonly isMain: (id: Id) => boolean;
	readonly overdue: (task: number) => boolean;
	readonly silent: (ended: { readonly why: string; readonly again: boolean }) => void;
	readonly endCommands: () => Promise<void>;
};

export class Runs {
	readonly #all = new Map<Id, Watched>();
	/** The conversations whose model didn't answer the last time either. */
	readonly #tried = new Set<Id>();
	readonly #open: () => OpenHarness | undefined;
	readonly #given: Given;

	/** Why a call was ended here, by its task, until its agent was told. */
	readonly why = new Map<number, string>();

	constructor(open: () => OpenHarness | undefined, given: Given) {
		this.#open = open;
		this.#given = given;
	}

	/** A run of `id` goes on. */
	goes(id: Id): void {
		if (this.#all.has(id)) return;
		const timer = setInterval(() => void this.#look(id), LOOK);
		this.#all.set(id, { sign: "", since: Date.now(), timer, looking: false });
	}

	/** Its model answered. */
	answered(id: Id): void {
		this.#tried.delete(id);
	}

	over(id: Id): void {
		clearInterval(this.#all.get(id)?.timer);
		this.#all.delete(id);
	}

	close(): void {
		for (const id of [...this.#all.keys()]) this.over(id);
	}

	async #look(id: Id): Promise<void> {
		const one = this.#all.get(id);
		const open = this.#open();
		if (one === undefined || open === undefined || open.closing || one.looking) return;
		one.looking = true;
		try {
			const conversation = await open.durable.conversation(id, BACKGROUND_CONTEXT);
			if (conversation === undefined) return this.over(id);
			const live = await conversation.commit(
				async (tx) => JSON.parse(JSON.stringify(await tx.doc(LiveDoc, id))) as LiveState,
				BACKGROUND_CONTEXT,
			);
			if (live.run === undefined) return this.over(id);
			const sign = signOf(live);
			if (sign !== one.sign) {
				one.sign = sign;
				one.since = Date.now();
			}
			const silent = Date.now() - one.since;
			if (silent >= DEAF) {
				// Someone pressed Stop, and it goes on all the same.
				const task = await open.durable.getTask(live.run.taskId, BACKGROUND_CONTEXT);
				if (task?.abortRequested === true) return await this.#anew();
			}
			const found = hanging(live, silent, HERE, this.#given.overdue);
			if (found === undefined) return;
			// Counted anew, whatever comes of it.
			one.since = Date.now();
			if (found.kind === "tool") {
				this.why.set(
					found.task,
					`${found.name} showed no sign of life for ${minutes(silent)} and was ended. Try it once more if it matters, then go another way.`,
				);
				await this.#ends(open.durable.abortTask(found.task as TaskId, BACKGROUND_CONTEXT));
			} else await this.#again(open, conversation, id, live.run.taskId, silent);
		} catch (error) {
			if (!open.closing) reportError("limits: looking at a run", error);
		} finally {
			one.looking = false;
		}
	}

	/** Waits for what was told to end, but not for ever. */
	async #ends(ending: Promise<unknown>): Promise<void> {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const late = new Promise<"late">((resolve) => {
			timer = setTimeout(() => resolve("late"), DEAF);
		});
		const how = await Promise.race([ending, late]);
		clearTimeout(timer);
		if (how === "late") await this.#anew();
	}

	/**
	 * Code that doesn't listen can be ended by nobody within its process, not by a Stop either. So this session's own worker
	 * ends, and Pi starts it anew where it was: that call is an interrupted one, and the rest goes on.
	 */
	async #anew(): Promise<void> {
		reportError("limits: starting this session's worker anew", new Error("something in it didn't end when told to"));
		await Promise.race([this.#given.endCommands(), new Promise((resolve) => setTimeout(resolve, 5_000))]);
		process.exit(1);
	}

	async #again(open: OpenHarness, conversation: Conversation, id: Id, run: TaskId, silent: number): Promise<void> {
		const main = this.#given.isMain(id);
		const again = main && !this.#tried.has(id);
		if (main)
			this.#given.silent({
				again,
				why: `The model didn't answer${again ? "" : ", twice in a row,"} for ${minutes(silent)}.`,
			});
		await this.#ends(
			open.durable.abortTask(run, BACKGROUND_CONTEXT).then(() => open.durable.waitForTask(run, BACKGROUND_CONTEXT)),
		);
		// A subagent's end is told to the agent that began it, which decides.
		if (!main) return;
		if (again) {
			this.#tried.add(id);
			await open.submit(
				conversationKey(id),
				{
					text: `The model gave no sign of life for ${minutes(silent)}, so its answer was ended. Go on where you were.`,
					requestId: `limits:${run}`,
					author: { kind: "plugin", plugin: limitsPlugin.name, name: "Limits" },
					whenBusy: "steer",
				},
				BACKGROUND_CONTEXT,
			);
			return;
		}
		this.#tried.delete(id);
		await conversation.commit(
			async (tx) =>
				void (await conversation.admit(tx, {
					type: "write",
					requestId: `limits:${run}`,
					entry: { kind: GaveUpEntry.kind, data: { minutes: Math.max(1, Math.round(silent / 60_000)) } },
				})),
			BACKGROUND_CONTEXT,
		);
	}
}

const minutes = (ms: number) =>
	ms < 90_000 ? `${Math.round(ms / 1_000)} seconds` : `${Math.round(ms / 60_000)} minutes`;
