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
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ControlAnswer } from "@earendil-works/pi-roam/v1/sessions";
import {
	chord,
	defineExtension,
	GenerationTask,
	hook,
	section,
	WorkerBusy,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	HarnessPlugins,
	type SessionObjects,
	SessionSettings,
	thingTools,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { Handled, NewTask, Overview, Session, Sessions, SettingsChange, TasksId, TasksKind, Work } from "./contract.ts";
import { serveLines } from "./lines.worker.ts";
import { tasksPlugin } from "./plugin.ts";
import { conflicted } from "./said.ts";

const INSTRUCTIONS = `The work of the project this session is in: pieces done by sessions of their own, each in its own copy of the project \
(git worktree), side by side. The person sees them on the project's home and answers there.

\`start\` splits pieces off; \`tell\` says something to one's session; \`read\` shows how all stand. Numbers name them. You are told \
when one is done or has a question, so never wait or poll. \`finish\` and \`need\` are for a piece's own session only.`;

export default defineFacet((host, self) => {
	serveLines(host);
	/** Where the agent's question stands: `said` in this turn, then `open` until its next one. */
	const question: { stands: "none" | "said" | "open" } = { stands: "none" };
	thingTools(self, TasksKind, {
		description:
			"The project's work: split pieces off to sessions of their own, several at once, tell them more, see how they stand.",
		instructions: INSTRUCTIONS,
		tools: ({ here }) => [
			start(here),
			read(here),
			take(here),
			tell(here),
			stop(here),
			set(here),
			land(here),
			one(here, "again", "Begins a piece anew, in a new session with a new copy"),
			one(here, "done", "Marks a piece done, whatever its session says; nothing of it is put on the main branch"),
			one(here, "remove", "Takes a piece off the project's home; its session stays"),
			...manage(here),
			finish(here),
			need(here, () => {
				question.stands = "said";
			}),
		],
	});
	contribute(host, tasksPlugin.id("watch"), (self) => {
		const settings = self.registry(SessionSettings);
		const runtime = self.registry(WorkerRuntime);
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
		self.contribute(HarnessPlugins, [
			defineExtension({
				name: tasksPlugin.id("watch"),
				sections: [
					section("project", async ({ conversationId }, context) => {
						if (!isMain(conversationId)) return undefined;
						const told = await work((held, ctx) => held.told({}, ctx), context);
						return told === "" ? undefined : told;
					}),
				],
				hooks: [
					hook(GenerationTask, {
						beforeRequest: (_request, api) => {
							if (question.stands === "open" && isMain(api.conversationId)) {
								question.stands = "none";
								report("saying it goes on", (held, ctx) => held.resumed({}, ctx));
							}
							return undefined;
						},
						onRunEnd: (end, api) => {
							if (!isMain(api.conversationId)) return;
							const stopped = end.kind === "unanswered" && end.reason === "aborted";
							// What a person says to a session stopped or asking sets it going again.
							if (question.stands === "said" || stopped) question.stands = "open";
							if (end.kind === "unanswered" && end.reason === "nothing_to_answer") return;
							const failed =
								end.kind === "answered" || stopped ? null : (end.detail ?? end.reason).slice(0, 2_000);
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
	return list === undefined || ids === undefined ? undefined : { list, ids: [...ids] };
};

function start(here: Here) {
	return defineTool({
		name: "start",
		description:
			"Splits pieces of work off to sessions of their own, in the order they matter, and answers their numbers. `brief`: all its session needs to know, it hears nothing else of this conversation: the goal, what counts as done and how to check it, decisions, files that matter, what is not its job. `after`: numbers of pieces to be done first; ones started in the same call count on from the highest number there is. `ask: true`: let the person say yes first, for something large or hard to undo; more than two at once are asked about anyway unless the person turned that off.",
		parameters: obj({ pieces: arr(NewTask, { min: 1, max: 30 }), ask: opt(bool()) }),
		structuredOutputSchema: Started,
		subject: startedOf as never,
		execute: async ({ pieces, ask }, _api, context) => {
			const { list, ids, proposed } = await act(
				here,
				(work, ctx) => work.start({ pieces, ask: ask === true }, ctx),
				context,
			);
			const next = proposed
				? "Proposed: the person sees them with a Start button. Say in a sentence or two what you propose, and end your turn."
				: "Started. Say briefly what you began, and end your turn.";
			return answered({ list, ids: [...ids], next });
		},
	});
}

function read(here: Here) {
	return defineTool({
		name: "read",
		description:
			"Reads the project's work: its settings and each piece with its number, state (proposed, waiting, working, needs, review, stopped, done), session and last note. `others`: sessions the person began on their own, with when something last happened in them; `take` goes on with one.",
		parameters: Nothing,
		structuredOutputSchema: Overview,
		replay: "safe",
		execute: async (_args, _api, context) => answered(await act(here, (work, ctx) => work.read({}, ctx), context)),
	});
}

const task = int();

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
			"Says something to a piece's session, which goes on with it: more to do, a change, the answer to its question. It knows its own work but not this conversation.",
		parameters: obj({ task, text: str({ min: 1, max: 20_000 }) }),
		structuredOutputSchema: Nothing,
		execute: async (given, _api, context) => {
			await act(here, (work, ctx) => work.tell(given, ctx), context);
			return answered(DONE);
		},
	});
}

function stop(here: Here) {
	return defineTool({
		name: "stop",
		description: "Stops a piece, or with `task: null` all of them. `tell` sets one going again.",
		parameters: obj({ task: nullable(int()) }),
		structuredOutputSchema: Nothing,
		execute: async (given, _api, context) => {
			await act(here, (work, ctx) => work.stop(given, ctx), context);
			return answered(DONE);
		},
	});
}

function set(here: Here) {
	return defineTool({
		name: "set",
		description:
			"Changes how work is done in this project, when the person asks for it. `rules`: what every piece's session is told besides its own brief, the whole text (it replaces what is kept; `read` gives it). `atOnce`: how many side by side. `lands`: finished work goes on the main branch by itself. `asks`: the person is asked before big work. `archives`: the sessions of finished pieces go to the Archive by themselves.",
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
		defineTool({
			name: "answers",
			description: `${ONLY} Reads what a session's agent answered last, the newest at the end, among its newest \`entries\` entries (10 by default), and whether it works now.`,
			parameters: obj({ session, entries: opt(int({ min: 1, max: 100 })) }),
			structuredOutputSchema: ControlAnswer,
			replay: "safe",
			execute: async ({ session, entries }, _api, context) =>
				answered(await act(here, (work, ctx) => work.answers({ session, entries: entries ?? 10 }, ctx), context)),
		}),
		defineTool({
			name: "say",
			description: `${ONLY} Writes to a session, which goes on with it once it is free.`,
			parameters: obj({ session, text: str({ min: 1, max: 20_000 }) }),
			structuredOutputSchema: Nothing,
			execute: async (given, _api, context) => {
				await act(here, (work, ctx) => work.say(given, ctx), context);
				return answered(DONE);
			},
		}),
		defineTool({
			name: "interrupt",
			description: `${ONLY} Stops what a session's agent is at. \`stopped: false\`: it wasn't at anything.`,
			parameters: obj({ session }),
			structuredOutputSchema: obj({ stopped: bool() }),
			execute: async (given, _api, context) =>
				answered(await act(here, (work, ctx) => work.interrupt(given, ctx), context)),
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

function finish(here: Here) {
	return defineTool({
		name: "finish",
		description:
			"For a session begun for a piece of the project's work: says it is done and puts its commits on the main branch. `note`: one to three plain sentences on what is there now and what you couldn't check. Answers what to do when it can't be put there.",
		parameters: obj({ note: str({ min: 1, max: 4_000 }) }),
		structuredOutputSchema: obj({ done: bool(), next: str() }),
		execute: async (given, _api, context) => {
			const finished = await act(here, (work, ctx) => work.finish(given, ctx), context);
			if (finished.kind === "conflict") return answered({ done: false, next: conflicted(finished.files) });
			const next = finished.kind === "landed" ? "It is on the main branch. End your turn." : "Noted. End your turn.";
			return answered({ done: true, next });
		},
	});
}

function need(here: Here, said: () => void) {
	return defineTool({
		name: "need",
		description:
			"For a session begun for a piece of the project's work: says what decision it can't go on without, in one clear question. `options`: up to 4 short answers the person can press. The answer reaches you as a message: end your turn.",
		parameters: obj({
			question: str({ min: 1, max: 4_000 }),
			options: opt(arr(str({ min: 1, max: 60 }), { max: 4 })),
		}),
		structuredOutputSchema: Nothing,
		execute: async ({ question, options }, _api, context) => {
			await act(here, (work, ctx) => work.need({ question, options: options ?? [] }, ctx), context);
			said();
			return answered(DONE);
		},
	});
}
