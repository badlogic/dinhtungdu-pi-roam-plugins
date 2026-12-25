// What the page asks the server for: a session's worktree, and whether new sessions of a place start in one.
import {
	arr,
	bool,
	int,
	lit,
	method,
	nullable,
	obj,
	Server,
	SessionId,
	type Static,
	str,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { worktreesPlugin } from "./plugin.ts";

/** The worktree a session works in, or why it got none. */
export const Now = obj({
	name: str(),
	branch: str(),
	/** The branch it came from and goes back to. */
	base: str(),
	/** Why the session has no worktree though it was to start in one; `""`: it has one. */
	problem: str(),
});
export type Now = Static<typeof Now>;

/** How the session's folder stands: whether it could have a worktree, and what its own has that the base doesn't. */
export const Look = obj({
	repository: bool(),
	/** The repository has a server its main branch is pushed to. */
	shared: bool(),
	dirty: int(),
	ahead: int(),
	behind: int(),
});
export type Look = Static<typeof Look>;

const Conflict = obj({ kind: lit("conflict"), files: arr(str()) });

export const UpdateAnswer = union([obj({ kind: lit("updated") }), Conflict]);
export const LandAnswer = union([
	obj({ kind: lit("landed"), commits: int(), pushed: bool(), local: bool() }),
	Conflict,
]);
export type LandAnswer = Static<typeof LandAnswer>;

/** A session's worktree, for whoever may choose where the session works. */
export const Worktree = worktreesPlugin.remote("worktree", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { now: nullable(Now) },
	methods: {
		look: method(obj({}), Look),
		/** Moves the session into a worktree of its own. */
		begin: method(obj({})),
		/** Puts its commits on top of the newest base. */
		update: method(obj({}), UpdateAnswer),
		/** Puts its commits on the base, shared if the repository is. */
		land: method(obj({}), LandAnswer),
		/** Moves the session back to the main folder and deletes the worktree with whatever is in it. */
		leave: method(obj({})),
	},
});

/** Whether new sessions of a place start in a worktree, for whoever may start one there. */
export const Start = worktreesPlugin.remote("start", {
	version: 1,
	params: { workspace: WorkspaceId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { on: bool() },
	methods: {
		/** Whether the place's folder is in a repository; gets the next worktree ready when they start in one. */
		look: method(obj({}), obj({ repository: bool() })),
		set: method(obj({ on: bool() })),
	},
});
