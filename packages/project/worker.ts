// The task list on a session's worker: the tools that plan and run a list, and, in a task's own session, the ones that
// say how it went. A task's session whose turn ends without a word is reported too, so no task is left hanging.
import {
	agentTool,
	arr,
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	contribute,
	defineFacet,
	int,
	obj,
	opt,
	type Reference,
	reportError,
	sessionOf,
	str,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	chord,
	defineExtension,
	GenerationTask,
	hook,
	WorkerBusy,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	HarnessPlugins,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	SessionSettings,
	thingTools,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { AT_ONCE_MAX, NewTask, Settings, Task, TasksId, TasksKind, Work } from "./contract.ts";
import { projectPlugin } from "./plugin.ts";
import { conflicted } from "./said.ts";

const FROM = `\`tasks\` from ${agentTool(Workspace.name, "things")} or a make's answer`;

const INSTRUCTIONS = `A list of tasks that is worked through by itself: each task gets a session of its own in the project, in its own copy \
(git worktree), several at once. Finished work goes on the main branch by itself.

To lead one: look at the project first. Split the work so that tasks can be done side by side and rarely touch the same \
files; let a task wait for another (\`after\`) only where it needs what that one makes. Its session knows nothing of this \
conversation: put in \`brief\` everything it needs: the goal, what counts as done and how to check it, decisions already made, \
the files that matter, what is not its job. Then \`run({ tasks, running: true })\`.
You are told when a task needs a decision and when the list comes to rest, so never wait or poll: end your turn.
\`finish\` and \`need\` are for a task's own session only.`;

export default defineFacet((host, self) => {
	/** Where the agent's question stands: `said` in this turn, then `open` until its next one. */
	const question: { stands: "none" | "said" | "open" } = { stands: "none" };
	thingTools(self, TasksKind, {
		description:
			"A project's tasks, done by sessions of their own, several at once: plan them, start them, see how they stand.",
		instructions: INSTRUCTIONS,
		tools: ({ here }) => [
			make(here),
			read(),
			add(),
			change(),
			remove(),
			run(),
			answer(),
			land(),
			done(),
			again(),
			finish(here),
			need(here, () => {
				question.stands = "said";
			}),
		],
	});
	contribute(host, projectPlugin.id("watch"), (self) => {
		const settings = self.registry(SessionSettings);
		const runtime = self.registry(WorkerRuntime);
		const busy = self.writable(0);
		self.contribute(WorkerBusy, busy);
		const tellWork = (what: string, say: (work: Reference<typeof Work>, ctx: Context) => Promise<unknown>) => {
			const { session, host: worker } = runtime.value;
			busy.set(busy.value + 1);
			void worker
				.root(async (ctx) => say(await ctx.get(Work, { session }), ctx), BACKGROUND_CONTEXT)
				.catch((error: unknown) => reportError(`project: ${what}`, error))
				.finally(() => busy.set(busy.value - 1));
		};
		const isMain = (conversation: Parameters<typeof conversationKey>[0]) => {
			const now = settings.value;
			return now?.known === true && !now.ended && now.main === conversationKey(conversation);
		};
		self.contribute(HarnessPlugins, [
			defineExtension({
				name: projectPlugin.id("watch"),
				hooks: [
					hook(GenerationTask, {
						beforeRequest: (_request, api) => {
							if (question.stands === "open" && isMain(api.conversationId)) {
								question.stands = "none";
								tellWork("saying it goes on", (work, ctx) => work.resumed({}, ctx));
							}
							return undefined;
						},
						onRunEnd: (end, api) => {
							if (!isMain(api.conversationId)) return;
							if (question.stands === "said") question.stands = "open";
							if (end.kind === "unanswered" && end.reason === "nothing_to_answer") return;
							const failed =
								end.kind === "answered"
									? null
									: end.reason === "aborted"
										? "It was stopped."
										: (end.detail ?? end.reason).slice(0, 2_000);
							tellWork("saying a turn ended", (work, ctx) =>
								work.ended({ run: String(end.taskId), failed }, ctx),
							);
						},
					}),
				],
			}),
		]);
	});
});

/** What a tool does things in: its call's scope. */
type Scope = Parameters<typeof getThingWith>[3];

function make(here: SessionObjects["here"]) {
	return defineTool({
		name: "make",
		description: `Makes a list of tasks in your session, or in a place (${WORKSPACE_FROM}); a list in your session starts its sessions beside yours. Answers \`{ tasks }\`. ${MAKER_NOTE}`,
		parameters: obj({ workspace: opt(WorkspaceId), name: str({ min: 1, max: 200 }) }),
		structuredOutputSchema: obj({ tasks: TasksId }),
		execute: async ({ workspace, name }, _api, context) =>
			answered({
				tasks: await chord((ctx) => makeAsAgents(here, workspace, TasksKind, { name, input: {} }, ctx), context),
			}),
	});
}

function read() {
	return defineTool({
		name: "read",
		description: `Reads a list (${FROM}): its settings and each task with its number, state (waiting, working, needs, review, done), session and last note.`,
		parameters: obj({ tasks: TasksId }),
		structuredOutputSchema: obj({ settings: Settings, tasks: arr(Task) }),
		replay: "safe",
		execute: async ({ tasks }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const held = await getThingWith(TasksKind, tasks, "read", ctx);
					return { settings: held.settings.value, tasks: [...held.tasks.value] };
				}, context),
			),
	});
}

const DONE = {};
const Nothing = obj({});
const task = int();

const running = (tasks: TasksId, ctx: Scope) => getThingWith(TasksKind, tasks, "lead", ctx);
type Running = Awaited<ReturnType<typeof running>>;
/** Does something with the list as the session's agents. */
const act = <T>(tasks: TasksId, does: (list: Running, ctx: Scope) => Promise<T>, context: Context) =>
	chord(async (ctx) => does(await running(tasks, ctx), ctx), context);
const workOf = (here: SessionObjects["here"], ctx: Scope) =>
	ctx.get(Work, { session: sessionOf(here.info.value.workspace) });

function add() {
	return defineTool({
		name: "add",
		description: `Adds tasks to a list (${FROM}), in the order they matter, and answers their numbers. \`brief\`: all its session needs to know, it hears nothing else. \`after\`: numbers of tasks to be done first; ones added in the same call count on from the highest number there is.`,
		parameters: obj({ tasks: TasksId, add: arr(NewTask, { min: 1, max: 50 }) }),
		structuredOutputSchema: obj({ added: arr(int()) }),
		execute: async ({ tasks, add }, _api, context) =>
			answered({ added: [...(await act(tasks, (list, ctx) => list.add({ tasks: add }, ctx), context))] }),
	});
}

function change() {
	return defineTool({
		name: "change",
		description: `Changes a task's title, brief or what it waits for (${FROM}). One already begun doesn't hear of it: use \`answer\`.`,
		parameters: obj({
			tasks: TasksId,
			task,
			title: opt(str({ min: 1, max: 200 })),
			brief: opt(str({ min: 1, max: 20_000 })),
			after: opt(arr(int(), { max: 50 })),
		}),
		structuredOutputSchema: Nothing,
		execute: async ({ tasks, ...given }, _api, context) => {
			await act(tasks, (list, ctx) => list.change(given, ctx), context);
			return answered(DONE);
		},
	});
}

const one = (name: "remove" | "done" | "again", description: string) =>
	defineTool({
		name,
		description: `${description} (${FROM}).`,
		parameters: obj({ tasks: TasksId, task }),
		structuredOutputSchema: Nothing,
		execute: async ({ tasks, task }, _api, context) => {
			await act(tasks, (list, ctx) => list[name]({ task }, ctx), context);
			return answered(DONE);
		},
	});
const remove = () => one("remove", "Takes a task off a list; its session stays");
const done = () => one("done", "Marks a task done, whatever its session says; nothing of it is put on the main branch");
const again = () => one("again", "Begins a task anew, in a new session with a new copy");

function run() {
	return defineTool({
		name: "run",
		description: `Starts or pauses a list (${FROM}) and sets how it runs. \`running\`: tasks are begun as soon as they can be; paused, those begun go on. \`atOnce\`: how many side by side, 1 to ${AT_ONCE_MAX}. \`lands\`: a finished task's work goes on the main branch by itself; off, it waits for a person.`,
		parameters: obj({
			tasks: TasksId,
			running: opt(bool()),
			atOnce: opt(int({ min: 1, max: AT_ONCE_MAX })),
			lands: opt(bool()),
		}),
		structuredOutputSchema: Nothing,
		execute: async ({ tasks, ...given }, _api, context) => {
			await act(tasks, (list, ctx) => list.set(given, ctx), context);
			return answered(DONE);
		},
	});
}

function answer() {
	return defineTool({
		name: "answer",
		description: `Tells a task's session something, such as the decision it needs (${FROM}); it goes on with it.`,
		parameters: obj({ tasks: TasksId, task, text: str({ min: 1, max: 20_000 }) }),
		structuredOutputSchema: Nothing,
		execute: async ({ tasks, ...given }, _api, context) => {
			await act(tasks, (list, ctx) => list.answer(given, ctx), context);
			return answered(DONE);
		},
	});
}

function land() {
	return defineTool({
		name: "land",
		description: `Puts the work of a task in \`review\` on the main branch, if the person wants it there (${FROM}). \`landed: false\`: it hit a conflict, which its session now sorts out.`,
		parameters: obj({ tasks: TasksId, task }),
		structuredOutputSchema: obj({ landed: bool() }),
		execute: async ({ tasks, task }, _api, context) =>
			answered(await act(tasks, (list, ctx) => list.land({ task }, ctx), context)),
	});
}

function finish(here: SessionObjects["here"]) {
	return defineTool({
		name: "finish",
		description:
			"For a session begun for a task: says the task is done and puts its commits on the main branch. `note`: one to three plain sentences on what is there now and what you couldn't check. Answers what to do when it can't be put there.",
		parameters: obj({ note: str({ min: 1, max: 4_000 }) }),
		structuredOutputSchema: obj({ done: bool(), next: str() }),
		execute: async ({ note }, _api, context) => {
			const finished = await chord(async (ctx) => (await workOf(here, ctx)).finish({ note }, ctx), context);
			return answered(
				finished.kind === "conflict"
					? { done: false, next: conflicted(finished.files) }
					: {
							done: true,
							next:
								finished.kind === "landed"
									? "It is on the main branch. End your turn."
									: "Noted. End your turn.",
						},
			);
		},
	});
}

function need(here: SessionObjects["here"], said: () => void) {
	return defineTool({
		name: "need",
		description:
			"For a session begun for a task: says what decision it can't go on without, in one clear question with the choices you see. The answer reaches you as a message: end your turn.",
		parameters: obj({ question: str({ min: 1, max: 4_000 }) }),
		structuredOutputSchema: Nothing,
		execute: async ({ question }, _api, context) => {
			await chord(async (ctx) => (await workOf(here, ctx)).need({ question }, ctx), context);
			said();
			return answered(DONE);
		},
	});
}
