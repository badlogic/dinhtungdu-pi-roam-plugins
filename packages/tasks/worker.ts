// A project's work on a session's worker: the tools that split it up and follow it, those a piece's own session ends
// with, what the conversation's agent is told of its part, and the word that a piece's turn ended, so none is left
// hanging.
import {
	arr,
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	contribute,
	defineFacet,
	described,
	int,
	nullable,
	obj,
	opt,
	type Reference,
	reportError,
	type SessionId,
	type Static,
	sessionOf,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { conversationKey, inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import {
	type AfterToolsDecision,
	chord,
	defineExtension,
	defineTask,
	GenerationTask,
	hook,
	hookTask,
	raiseAsAgents,
	section,
	ToolTask,
	WorkerBusy,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import { MachineUploads } from "@earendil-works/pi-roam/v1/worker/environments";
import {
	answered,
	defineTool,
	HarnessPlugins,
	type SessionObjects,
	SessionSettings,
	thingTools,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { serveAsker } from "./asker.worker.ts";
import {
	CALM,
	Change,
	Half,
	Handled,
	Later,
	NewTask,
	Option,
	Overview,
	PICTURES_MAX,
	Seen,
	Session,
	Sessions,
	SettingsChange,
	Shown,
	TasksId,
	TasksKind,
	Told,
	When,
	Work,
} from "./contract.ts";
import { LimitRules, OF_PIECES, Silences } from "./limits.ts";
import { serveLines } from "./lines.worker.ts";
import { ORIGINS, Origins } from "./notify.ts";
import { tasksPlugin } from "./plugin.ts";
import { packed, SHELF } from "./proof.ts";
import { type Given, shelve, unshelve } from "./proof.worker.ts";
import { DecisionRequest } from "./request.ts";
import { conflicted, unusable } from "./said.ts";
import { serveSight } from "./sight.worker.ts";
import { isHeavy, NO_LOCK, waitsForLock } from "./turns.ts";

const INSTRUCTIONS = `The work of the project this session is in: pieces done by sessions of their own, each in its own copy of the project \
(git worktree). The person sees them on the project's home and in its conversation, and answers there.

\`start\` splits pieces off, \`change\` says what runs when, \`tell\` says something to one, \`read\` shows how all stand and \`look\` one \
closely. Numbers name them. The project's conversation is told when one is done or has a question, so never wait or poll. \
\`finish\` is for a piece's own session only. \`need\` asks the person for a decision, for a piece's session and the project's \
conversation, and \`decide\` keeps the answer they gave in words.`;

/** Ends a run without a word: what a wake-up that found nothing to tell asks for. */
const Hush = defineTask<null, { phase: "done" }, AfterToolsDecision>({
	name: tasksPlugin.id("hush"),
	version: 1,
	initial: () => ({ phase: "done" }),
	phases: {
		done: (_task, runtime, context) =>
			runtime.commit(
				() => ({ status: "terminal", outcome: { status: "completed", result: { terminate: true } } }),
				context,
			),
	},
	abort: (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

export default defineFacet((host, self) => {
	serveLines(host);
	serveSight(host);
	serveAsker(host);
	self.contribute(Origins, ORIGINS);
	/** The main conversation's run: whether the project knows that one is under way, and whether it is to end unsaid. */
	const now = { running: false, hushed: false };
	/** What keeps pictures, once an object can say it: a facet's own setup reads no registry. */
	let keeper: Keeper | undefined;
	thingTools(self, TasksKind, {
		description:
			"The project's work: split pieces off to sessions of their own, tell them more, decide what runs when, see how they stand.",
		instructions: INSTRUCTIONS,
		tools: ({ here }) => [
			start(here),
			read(here),
			look(here),
			take(here),
			tell(here),
			change(here),
			stop(here),
			wake(here, () => {
				now.hushed = true;
			}),
			set(here),
			land(here),
			one(here, "again", "Begins a piece anew, in a new session with a new copy"),
			one(here, "done", "Marks a piece done, whatever its session says; nothing of it is put on the main branch"),
			one(here, "remove", "Takes a piece off the project's home; its session stays"),
			undo(here),
			...manage(here),
			finish(here, () => keeper),
			show(here),
			need(here),
			decide(here),
		],
	});
	contribute(host, tasksPlugin.id("watch"), (self) => {
		const settings = self.registry(SessionSettings);
		const runtime = self.registry(WorkerRuntime);
		const uploads = self.registry(MachineUploads);
		keeper = {
			images: runtime.value.images,
			uploads: (env, context) => uploads.value.folder(env, context),
		};
		const busy = self.writable(0);
		self.contribute(WorkerBusy, busy);
		const work = <T>(does: (work: Reference<typeof Work>, ctx: Context) => Promise<T>, context: Context) => {
			const { session, host: worker } = runtime.value;
			return worker.root(async (ctx) => does(await ctx.get(Work, { session }), ctx), context);
		};
		const report = (what: string, say: (work: Reference<typeof Work>, ctx: Context) => Promise<unknown>) => {
			busy.set(busy.value + 1);
			void work(say, BACKGROUND_CONTEXT)
				.catch((error: unknown) => reportError(`tasks: ${what}`, error))
				.finally(() => busy.set(busy.value - 1));
		};
		const isMain = (conversation: Parameters<typeof conversationKey>[0]) => {
			const now = settings.value;
			return now?.known === true && !now.ended && now.main === conversationKey(conversation);
		};
		self.contribute(LimitRules, async (context) =>
			(await work((held, ctx) => held.isPiece({}, ctx), context)) ? OF_PIECES : undefined,
		);
		/** The calls that have a turn on the machine. */
		const turns = new Set<string>();
		/** Why the run that ends now does, where no person stopped it. */
		let silence: { readonly why: string; readonly again: boolean } | undefined;
		self.contribute(Silences, (ended) => {
			silence = ended;
		});
		self.contribute(HarnessPlugins, [
			defineExtension({
				name: tasksPlugin.id("watch"),
				tasks: [Hush],
				sections: [
					section("project", async ({ conversationId }, context) => {
						if (!isMain(conversationId)) return undefined;
						const told = await work((held, ctx) => held.told({}, ctx), context);
						return told === "" ? undefined : told;
					}),
				],
				hooks: [
					hook(ToolTask, {
						beforeTool: async (call, api, context) => {
							const { command } = call.arguments;
							if (call.name !== "bash" || typeof command !== "string") return undefined;
							const locks = waitsForLock(command);
							if (!locks && !isHeavy(command)) return undefined;
							if (!(await work((held, ctx) => held.isPiece({}, ctx), context))) return undefined;
							if (locks) return { block: NO_LOCK };
							const why = await work((held, ctx) => held.turn({ call: String(api.taskId) }, ctx), context);
							if (why !== "") return { block: why };
							turns.add(String(api.taskId));
							return undefined;
						},
						afterTool: (_call, _result, api) => {
							const call = String(api.taskId);
							if (turns.delete(call))
								report("saying a heavy run is over", (held, ctx) => held.turnOver({ call }, ctx));
							return undefined;
						},
					}),
					hook(GenerationTask, {
						beforeRequest: (_request, api) => {
							if (!now.running && isMain(api.conversationId)) {
								now.running = true;
								now.hushed = false;
								report("saying it goes on", (held, ctx) => held.resumed({}, ctx));
							}
							return undefined;
						},
						afterTools: async (_assistant, _results, api, context) => {
							if (!now.hushed || !isMain(api.conversationId)) return undefined;
							now.hushed = false;
							// Never to a person: what they say is answered.
							const { items } = await api.entries({ order: "descending" }, 100, undefined, context);
							const by = items.map(inputAuthor).find((author) => author !== undefined);
							return by === undefined || by.kind === "person" ? undefined : { tasks: [hookTask(Hush, null)] };
						},
						onRunEnd: (end, api) => {
							if (!isMain(api.conversationId)) return;
							const aborted = end.kind === "unanswered" && end.reason === "aborted";
							const ended = aborted ? silence : undefined;
							silence = undefined;
							const stopped = aborted && ended === undefined;
							now.running = false;
							if (end.kind === "unanswered" && end.reason === "nothing_to_answer") return;
							// Its model is asked once more, and it goes on.
							if (ended?.again === true) return;
							const failed =
								end.kind === "answered" || stopped
									? null
									: (ended?.why ?? end.detail ?? end.reason).slice(0, 2_000);
							report("saying a turn ended", (held, ctx) =>
								held.ended({ run: String(end.taskId), failed, stopped }, ctx),
							);
						},
					}),
				],
			}),
		]);
	});
});

type Here = SessionObjects["here"];
const DONE = {};
const Nothing = obj({});

/** Does something with the project's work as this session. */
const act = <T>(
	here: Here,
	does: (work: Reference<typeof Work>, ctx: Context) => Promise<T>,
	context: Context,
): Promise<T> => {
	const session: SessionId = sessionOf(here.info.value.workspace);
	return chord(async (ctx) => does(await ctx.get(Work, { session }), ctx), context);
};

const Started = obj({ list: TasksId, ids: arr(int()), next: str() });

/** What a start began, for its card: a settled script keeps nothing else of its calls. */
const startedOf = (_args: unknown, outcome: { readonly structuredOutput?: unknown } | undefined) => {
	const { list, ids } = (outcome?.structuredOutput ?? {}) as Partial<Static<typeof Started>>;
	// A call that failed began none: said as `null`, as it is kept as JSON.
	return list === undefined || ids === undefined ? null : { list, ids: [...ids] };
};

const LEAD = "For the project's own conversation.";
const task = int();
const MODEL =
	"`model` ({ provider, model } from `pi__providers__model_provider`) and `thinking`: what it runs on, only when the person asks for another.";
const WAIT = `\`wait\`: hold it back, by a reason in a few words a person may read, or "${CALM}" for until the machine has room (it then begins by itself).`;

function start(here: Here) {
	return defineTool({
		name: "start",
		description: `Splits pieces of work off to sessions of their own, in the order they matter, and answers their numbers. Each begins at once unless you say otherwise. \`brief\`: all its session needs to know, it hears nothing else of this conversation: the goal, what counts as done and how to check it, decisions, files that matter, what is not its job. \`after\`: numbers of pieces to be done first; ones started in the same call count on from the highest number there is. ${WAIT} ${MODEL} \`ask: true\`: let the person say yes first, for what can't be undone or costs a lot.`,
		parameters: obj({ pieces: arr(NewTask, { min: 1, max: 30 }), ask: opt(bool()) }),
		structuredOutputSchema: Started,
		subject: startedOf as never,
		execute: async ({ pieces, ask }, _api, context) => {
			const { list, ids, proposed, waits } = await act(
				here,
				(work, ctx) => work.start({ pieces, ask: ask === true }, ctx),
				context,
			);
			const next = proposed
				? "Proposed: the person sees them with a Start button. Say in a sentence or two what you propose, and end your turn."
				: waits !== ""
					? `Not begun yet. ${waits}`
					: "Started. Set your next wake-up, say briefly what you began, and end your turn.";
			return answered({ list, ids: [...ids], next });
		},
	});
}

function read(here: Here) {
	return defineTool({
		name: "read",
		description:
			"Reads how all of the project's work stands, in one call: each piece with its number, state and a line that says how it is (`says`), its last note, its cost; `machines`: what they run on, how busy it is; `usual`: how long pieces take here; `wake`, `later`: what you set; `since`: what happened since the person was last here; `cost`: in dollars at list price; `others`: sessions the person began on their own, `take` goes on with one.",
		parameters: Nothing,
		structuredOutputSchema: Overview,
		replay: "safe",
		execute: async (_args, _api, context) => answered(await act(here, (work, ctx) => work.read({}, ctx), context)),
	});
}

const Whom = {
	task: opt(described(task, "A piece's number.")),
	session: opt(described(WorkspaceId, "Or a session of the project that does no piece, from `sessions` or `others`.")),
};

function look(here: Here) {
	return defineTool({
		name: "look",
		description:
			"Looks at one piece's work closely, or at a session's: what it is at, its brief, what its agent said last, its commits and changed files, what isn't committed, the project's checks, its cost, and its `pictures` as files, each with the view `now` and `before` it (`path`; look at one with `image(await tools.read({ path }))`).",
		parameters: obj(Whom),
		structuredOutputSchema: Seen,
		replay: "safe",
		execute: async (given, _api, context) => answered(await act(here, (work, ctx) => work.look(given, ctx), context)),
	});
}

function take(here: Here) {
	return defineTool({
		name: "take",
		description:
			"Goes on with a session the person began on their own (`session` from `read`'s `others`), as a piece of the project's work: it keeps all it knows and gets `text` as what to do now. It works in a copy of the project of its own from then on. Ask the person first, unless you manage this project.",
		parameters: obj({ session: WorkspaceId, text: str({ min: 1, max: 20_000 }) }),
		structuredOutputSchema: Started,
		subject: startedOf as never,
		execute: async (given, _api, context) => {
			const { list, ids } = await act(here, (work, ctx) => work.take(given, ctx), context);
			return answered({ list, ids: [...ids], next: "It goes on. Say so briefly, and end your turn." });
		},
	});
}

function tell(here: Here) {
	return defineTool({
		name: "tell",
		description:
			'Says something to a piece\'s session, which goes on with it: a correction, more to do, the answer to its question. It knows its own work but not this conversation. `when`: "now" (as it is if left out), it reads it at its next step; "after", once what it is at is done; "instead", what it is at is stopped first. Answers how it was delivered.',
		parameters: obj({ ...Whom, text: str({ min: 1, max: 20_000 }), when: opt(When) }),
		structuredOutputSchema: Told,
		execute: async ({ when, ...given }, _api, context) =>
			answered(await act(here, (work, ctx) => work.tell({ ...given, when: when ?? "now" }, ctx), context)),
	});
}

function change(here: Here) {
	return defineTool({
		name: "change",
		description: `Changes a piece. One not begun: \`first\` puts it ahead of the others that wait, \`begin: true\` begins it now whatever it waits for (a proposed one only once the person said yes here), \`after\` says anew what it waits for, \`wait: ""\` no longer holds it back; \`title\`, \`brief\`. ${WAIT} One that began has its \`title\` and its model. ${MODEL}`,
		parameters: obj({ task, ...Change }),
		structuredOutputSchema: obj({ says: str() }),
		execute: async (given, _api, context) =>
			answered(await act(here, (work, ctx) => work.change(given, ctx), context)),
	});
}

function stop(here: Here) {
	return defineTool({
		name: "stop",
		description: "Stops a piece, a session, or with `task: null` all pieces. `tell` sets one going again.",
		parameters: obj({ task: opt(nullable(int())), session: Whom.session }),
		structuredOutputSchema: obj({ stopped: bool() }),
		execute: async (given, _api, context) => answered(await act(here, (work, ctx) => work.stop(given, ctx), context)),
	});
}

function wake(here: Here, hush: () => void) {
	return defineTool({
		name: "wake",
		description: `${LEAD} Sets when you look at the work next: in \`minutes\`, or \`at\` (epoch ms). There is one, a new one takes its place, and \`minutes: 0\` is none. You get a message then with how everything stands. With \`after\` (pieces' numbers) it is kept beside that instead: once all of them are done, \`why\` comes back to you as what to do then; \`why: ""\` drops it. \`quiet: true\`: ends your turn here without a word, and the chat shows nothing of it: for a wake-up or news with nothing in it for the person. Alone it leaves the wake-up as it is.`,
		parameters: obj({
			minutes: opt(int({ min: 0, max: 60 * 24 * 30 })),
			at: opt(int({ min: 1 })),
			after: opt(arr(int(), { min: 1, max: 50 })),
			why: opt(str({ max: 2_000 })),
			quiet: opt(bool()),
		}),
		structuredOutputSchema: obj({ next: opt(int()), later: opt(arr(Later)) }),
		execute: async ({ minutes, at, after, why, quiet }, _api, context) => {
			// Nothing to tell, and the wake-up set before stays.
			if (quiet === true && minutes === undefined && at === undefined && after === undefined) {
				hush();
				return answered({});
			}
			const given = minutes === undefined || minutes === 0 ? at : Date.now() + minutes * 60_000;
			const { next, later } = await act(
				here,
				(work, ctx) =>
					work.wake(
						{
							...(given === undefined ? {} : { at: given }),
							...(after === undefined ? {} : { after }),
							why: why ?? "",
						},
						ctx,
					),
				context,
			);
			if (quiet === true) hush();
			return answered({ ...(next === 0 ? {} : { next }), later });
		},
	});
}

function undo(here: Here) {
	return defineTool({
		name: "undo",
		description: `${LEAD} Takes back what a piece put on the main branch, by a new commit; nothing is rewritten. Only when the person just asked for it. It is done as a piece of its own; \`done: false\`: later work is in the way, and its session sorts that out.`,
		parameters: obj({ task }),
		structuredOutputSchema: obj({ task, done: bool() }),
		execute: async (given, _api, context) => answered(await act(here, (work, ctx) => work.undo(given, ctx), context)),
	});
}

function set(here: Here) {
	return defineTool({
		name: "set",
		description:
			"Changes how work is done in this project, when the person asks for it. `rules`: what every piece's session is told besides its own brief, the whole text (it replaces what is kept). `lands`: finished work goes on the main branch by itself. `asks`: the person is asked before big work. `archives`: the sessions of finished pieces go to the Archive by themselves.",
		parameters: SettingsChange,
		structuredOutputSchema: Nothing,
		execute: async (given, _api, context) => {
			await act(here, (work, ctx) => work.set(given, ctx), context);
			return answered(DONE);
		},
	});
}

function land(here: Here) {
	return defineTool({
		name: "land",
		description:
			"Puts a piece in `review` on the main branch, if the person wants it there. `landed: false`: it hit a conflict, which its session now sorts out.",
		parameters: obj({ task }),
		structuredOutputSchema: obj({ landed: bool() }),
		execute: async (given, _api, context) => answered(await act(here, (work, ctx) => work.land(given, ctx), context)),
	});
}

/** What the project's conversation does with any session of the project, while it is trusted to; refused to all others. */
function manage(here: Here) {
	const ONLY = "For the project's own conversation, while it manages the project.";
	const session = described(WorkspaceId, "From `sessions`.");
	const several = described(Sessions, "From `sessions`.");
	return [
		defineTool({
			name: "sessions",
			description: `${ONLY} Lists every session of the project, whoever began it, the last used first: name, state, when something last happened in it (epoch ms) and the number of the piece it does. \`archived: true\`: those in the Archive instead.`,
			parameters: obj({ archived: opt(bool()) }),
			structuredOutputSchema: arr(Session),
			replay: "safe",
			execute: async ({ archived }, _api, context) =>
				answered(await act(here, (work, ctx) => work.sessions({ archived: archived === true }, ctx), context)),
		}),
		defineTool({
			name: "archive",
			description: `${ONLY} Puts sessions in the Archive. \`left\`: those it left where they are, with why: at work, or with work that would be left behind. \`stop: true\` stops one at work first: only when the person named it.`,
			parameters: obj({ sessions: several, stop: opt(bool()) }),
			structuredOutputSchema: Handled,
			execute: async ({ sessions, stop }, _api, context) =>
				answered(await act(here, (work, ctx) => work.archive({ sessions, stop: stop === true }, ctx), context)),
		}),
		defineTool({
			name: "restore",
			description: `${ONLY} Takes sessions out of the Archive (\`sessions({ archived: true })\`).`,
			parameters: obj({ sessions: several }),
			structuredOutputSchema: Handled,
			execute: async (given, _api, context) =>
				answered(await act(here, (work, ctx) => work.restore(given, ctx), context)),
		}),
		defineTool({
			name: "rename",
			description: `${ONLY} Gives a session another name.`,
			parameters: obj({ session, name: str({ min: 1, max: 200 }) }),
			structuredOutputSchema: Nothing,
			execute: async (given, _api, context) => {
				await act(here, (work, ctx) => work.rename(given, ctx), context);
				return answered(DONE);
			},
		}),
	];
}

const one = (here: Here, name: "again" | "done" | "remove", description: string) =>
	defineTool({
		name,
		description: `${description}.`,
		parameters: obj({ task }),
		structuredOutputSchema: Nothing,
		execute: async (given, _api, context) => {
			await act(here, (work, ctx) => work[name](given, ctx), context);
			return answered(DONE);
		},
	});

const File = str({ min: 1, max: 2_000 });
const MORE =
	"Not finished: more was said to you, which reaches you now or as your turn ends. Do that, then call `finish` again.";

type Env = Parameters<typeof shelve>[1]["env"];
type Keeper = {
	readonly images: Parameters<typeof shelve>[1]["images"];
	readonly uploads: (env: Env, context: Context) => Promise<string>;
};

/** Puts what a session shows of its work where it is kept. */
async function shelved(
	here: Here,
	keeper: Keeper | undefined,
	given: readonly Given[],
	env: Env | undefined,
	context: Context,
): Promise<Awaited<ReturnType<typeof shelve>>> {
	if (given.length === 0) return { pictures: [], wrong: [] };
	if (env === undefined || keeper === undefined)
		return { pictures: [], wrong: ["You work on no machine with files."] };
	const place = await act(here, (work, ctx) => work.shelf({}, ctx), context);
	const folder = await env.joinPath([await keeper.uploads(env, context), place, SHELF], context);
	if (!folder.ok) throw new Error(folder.error.message);
	return shelve(given, { env, images: keeper.images, folder: folder.value }, context);
}

function finish(here: Here, keeper: () => Keeper | undefined) {
	return defineTool({
		name: "finish",
		description:
			"For a session begun for a piece of the project's work: says it is done and puts its commits on the main branch. `note`: one to three plain sentences on what is there now and what you couldn't check. `pictures`: what it changed on screen, as files (`path`: png or jpg), what says most first; `before`: the same view without your work, if there was one; `video`: a silent film of the view where something moves (mp4, webm or mov, at most 20 seconds), with a still of it as `path`. The person judges your work by them. Answers what to do when it can't be put there.",
		parameters: obj({
			note: str({ min: 1, max: 4_000 }),
			pictures: opt(arr(obj({ path: File, before: opt(File), video: opt(File) }), { max: PICTURES_MAX })),
		}),
		structuredOutputSchema: obj({ done: bool(), next: str() }),
		execute: async ({ note, pictures: given = [] }, { env }, context) => {
			const { pictures, wrong } = await shelved(here, keeper(), given, env, context);
			if (wrong.length > 0) return answered({ done: false, next: unusable(wrong) });
			const finished = await act(here, (work, ctx) => work.finish({ note, pictures }, ctx), context);
			if ((finished.kind === "more" || finished.kind === "conflict") && env !== undefined)
				await unshelve(pictures, env, context);
			if (finished.kind === "more") return answered({ done: false, next: MORE });
			if (finished.kind === "conflict") return answered({ done: false, next: conflicted(finished.files) });
			const next = finished.kind === "landed" ? "It is on the main branch. End your turn." : "Noted. End your turn.";
			return answered({ done: true, next });
		},
	});
}

/** What the conversation shows, for its card. */
const shownOf = (_args: unknown, outcome: { readonly structuredOutput?: unknown } | undefined) => {
	const { shown } = (outcome?.structuredOutput ?? {}) as { readonly shown?: readonly Shown[] };
	return shown === undefined ? null : packed(shown);
};

function show(here: Here) {
	return defineTool({
		name: "show",
		description: `${LEAD} Shows the person what pieces changed on screen, in the chat over your answer: at most three pictures side by side, before and after, and videos. \`tasks\`: whose, the one that matters most first; left out, the newest there is ("show me"). Look at them yourself first (\`look\`, then \`read\` each): what is plainly wrong goes back to its piece with \`tell\` and isn't shown.`,
		parameters: obj({ tasks: opt(arr(int(), { min: 1, max: 3 })) }),
		structuredOutputSchema: obj({ shown: arr(Shown), next: str() }),
		subject: shownOf as never,
		execute: async (given, _api, context) => {
			const shown = await act(here, (work, ctx) => work.show(given, ctx), context);
			return answered({
				shown: [...shown],
				next: "They stand in the chat. Say your short answer now, not what they show.",
			});
		},
	});
}

function need(here: Here) {
	return defineTool({
		name: "need",
		description:
			"For a session begun for a piece of the project's work, and for the project's own conversation: asks the person for one decision only they can make. It stands in the chat as a card and in their Inbox, answered with one press; call it once for each decision. `question`: one or two plain sentences they understand without having followed along. `options`: up to 4 short answers to press, the one you recommend first. `because`: half a line why you recommend that one. `unanswered`: what happens if they don't answer, half a sentence, only where it matters. The answer reaches you as a message: end your turn.",
		parameters: obj({
			question: str({ min: 1, max: 4_000 }),
			options: opt(arr(Option, { max: 4 })),
			because: opt(Half),
			unanswered: opt(str({ max: 300 })),
		}),
		structuredOutputSchema: obj({ decision: int(), next: str() }),
		execute: async ({ question, options = [], because = "", unanswered = "" }, _api, context) => {
			const given = { question, options, because, unanswered };
			const { list, decision } = await act(here, (work, ctx) => work.need(given, ctx), context);
			const input = { session: here.info.value.workspace, list, decision, ...given };
			let request = "";
			try {
				request = (await raiseAsAgents(DecisionRequest, { input, why: "" }, context)).request;
			} finally {
				// Without its request nobody would see it: then nothing was asked.
				await act(here, (work, ctx) => work.asked({ decision, request }, ctx), context);
			}
			return answered({ decision, next: "Asked. Don't repeat the question; end your turn." });
		},
	});
}

function decide(here: Here) {
	return defineTool({
		name: "decide",
		description:
			"Keeps what the person decided in words, here, about an open decision (its number): it reaches who asked, and its card folds. `answer`: what they decided, in their words or as one of its options. Only for a decision they made, never for a question or a comment about it. On one answered already it changes the answer, as long as nothing was built on it.",
		parameters: obj({ decision: int(), answer: str({ min: 1, max: 4_000 }) }),
		structuredOutputSchema: Nothing,
		execute: async (given, _api, context) => {
			await act(here, (work, ctx) => work.decide(given, ctx), context);
			return answered(DONE);
		},
	});
}
