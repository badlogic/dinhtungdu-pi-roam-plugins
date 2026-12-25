// What is kept: the commands of each folder with checks, and each session's last run and goal. Server code of this
// plugin only: it checks no caller.
import {
	arr,
	bool,
	eq,
	type FacetHost,
	int,
	json,
	method,
	nullable,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Goal, Result } from "./contract.ts";
import { checksPlugin } from "./plugin.ts";

const Strings = arr(str());

/** A folder of a repository, the same in all its worktrees, and what is run there. */
const PROJECT = {
	machine: str<MachineId>(),
	repository: str(),
	below: str(),
	commands: json(Strings, { version: 1 }),
	/** What an agent would have instead, until a person says. */
	proposed: json(nullable(Strings), { version: 1 }),
};
const Project = obj({ ...PROJECT, commands: Strings, proposed: nullable(Strings) });
export type Project = Static<typeof Project>;

const Kept = nullable(obj({ tree: str(), results: arr(Result), at: int() }));
const SESSION = {
	session: SessionId,
	run: json(Kept, { version: 1 }),
	goal: json(nullable(Goal), { version: 1 }),
	/** Its goal isn't over: what a stop of the server cut off goes on. */
	going: bool(),
};
const Session = obj({ session: SessionId, run: Kept, goal: nullable(Goal), going: bool() });
export type Session = Static<typeof Session>;

const Projects = checksPlugin.table("projects", {
	version: 1,
	columns: PROJECT,
	key: ["machine", "repository", "below"],
});
const Sessions = checksPlugin.table("sessions", {
	version: 1,
	columns: SESSION,
	key: ["session"],
	indexes: { by_going: ["going"] },
});

export const ChecksStore = checksPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		projects: queries(Project, { all: obj({}) }),
		sessions: queries(Session, { one: obj({ session: SessionId }), going: obj({}) }),
		putProject: method(Project),
		dropProject: method(obj({ machine: str<MachineId>(), repository: str(), below: str() })),
		putRun: method(obj({ session: SessionId, run: Kept })),
		putGoal: method(obj({ session: SessionId, goal: nullable(Goal) })),
		drop: method(obj({ session: SessionId })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(ChecksStore, (_params, self) => {
		const projects = self.table(Projects);
		const sessions = self.table(Sessions);
		return {
			projects: self.queries(
				projects,
				{ map: (row) => ({ ...row }) },
				{ all: (_params: Record<string, never>) => query(Projects).orderBy((row) => row.repository, "asc") },
			),
			sessions: self.queries(
				sessions,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ session }: { session: SessionId }) => query(Sessions).where((row) => eq(row.session, session)),
					going: (_params: Record<string, never>) => query(Sessions).where((row) => eq(row.going, true)),
				},
			),
			putProject: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(projects, row);
					return null;
				}, ctx),
			dropProject: ({ machine, repository, below }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(projects, { machine, repository, below });
					return null;
				}, ctx),
			putRun: ({ session, run }, ctx) =>
				self.tx(async (tx) => {
					const old = await tx.get(sessions, { session });
					tx.put(sessions, { session, run, goal: old?.goal ?? null, going: old?.going ?? false });
					return null;
				}, ctx),
			putGoal: ({ session, goal }, ctx) =>
				self.tx(async (tx) => {
					const old = await tx.get(sessions, { session });
					tx.put(sessions, { session, run: old?.run ?? null, goal, going: goal?.over === "" });
					return null;
				}, ctx),
			drop: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(sessions, key);
					return null;
				}, ctx),
		};
	});
}
