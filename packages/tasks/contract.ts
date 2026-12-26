// A project's work (`tung.tasks.list`, one per project, a configuration): the pieces its conversation split off, each done
// by a session of its own, and where each stands. People steer it from the project's home, or with whatever else holds it.
// What it is made of is in `shapes.ts`, what transcripts have of it in `entries.ts`; the sessions reach it through `work.ts`.
import { arr, type IdOf, obj, Server, SessionId, str, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { TasksKindV10 } from "./history.ts";
import { tasksPlugin } from "./plugin.ts";
import { Task } from "./shapes.ts";

export * from "./entries.ts";
export * from "./shapes.ts";

/** A project's home: its message box with what is going on under it. */
export const HomeView = tasksPlugin.view("home");

/** Version 11: what done means for a piece, and how it was found in the running app. */
export const TasksKind = TasksKindV10.evolve((e) => e.state("tasks", arr(Task)));

export const TasksId = str<TasksId>();
export type TasksId = IdOf<typeof TasksKind>;

/** Which sessions are projects' conversations: a project's own, so the sidebar lists them as no session of it. */
export const Conversations = tasksPlugin.remote("conversations", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { all: arr(obj({ session: SessionId, project: WorkspaceId })) },
	methods: {},
});

/** Every project's work, wherever it is. */
export const AllWork = tasksPlugin.selection("all", {
	kinds: [TasksKind],
	depth: "everything",
	sort: [{ by: "touchedAt", dir: "desc" }],
});
