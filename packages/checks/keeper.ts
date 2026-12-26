// One session's checks: where it works, the fingerprint of the files there while anyone looks, and the runs. Server code
// of this plugin only: it checks no caller, and acts as the server.
import {
	arr,
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	type Ctx,
	type FacetHost,
	invalid,
	type MessageData,
	MessageSchema,
	method,
	nullable,
	obj,
	type PiRoamPrincipal,
	type Reference,
	reportError,
	SessionId,
	type Static,
	str,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { Base, Change } from "./change.ts";
import { Commands, Outcome, Result, Standing } from "./contract.ts";
import { messages } from "./messages.ts";
import { checksPlugin } from "./plugin.ts";
import { ProofStore } from "./proofs.ts";
import { passes, type Run, sameCommands, standingOf } from "./rules.ts";
import { ChecksStore, type Project } from "./store.ts";
import { Checkouts, type Place } from "./tree.ts";
import { locationOf, ProgramError, reached } from "./where.ts";

/** How long a change of the files waits for more of them. */
const SETTLE = 400;
/** How often it looks without being told: the session may work elsewhere by now, or its machine tell of no changes. */
const LOOK = 20_000;

const Live = obj({
	machine: str<MachineId>(),
	repository: str(),
	below: str(),
	/** The files' fingerprint, `""` while it isn't known or nobody needs it. */
	tree: str(),
	/** The run under way. */
	running: nullable(arr(Result)),
	problem: nullable(MessageSchema),
	/** The folder was looked at once. */
	looked: bool(),
});
export type Live = Static<typeof Live>;
const NOWHERE: Live = {
	machine: "" as MachineId,
	repository: "",
	below: "",
	tree: "",
	running: null,
	problem: null,
	looked: false,
};

export const Keeper = checksPlugin.local("keeper", {
	version: 1,
	params: { session: SessionId },
	members: {
		live: Live,
		suggested: method(obj({}), arr(str())),
		use: method(obj({ commands: Commands })),
		/** Whether anything is to be decided: not for the commands already in force. */
		propose: method(obj({ commands: Commands }), obj({ proposed: nullable(arr(str())) })),
		dismiss: method(obj({})),
		standing: method(obj({}), Standing),
		/** The files as they are now, and where. */
		files: method(obj({}), obj({ machine: str<MachineId>(), repository: str(), tree: str() })),
		/** How they stand before something is done with them. */
		base: method(obj({}), Base),
		/** What was done with them since `base`, in this checkout. */
		changed: method(obj({ base: nullable(Base) }), Change),
		patch: method(Change, obj({ text: str() })),
		/** The files of a commit, named the same way; `""`: there is no such commit. */
		filesAt: method(obj({ commit: str() }), obj({ tree: str() })),
		/** Something to follow the files for has come or gone. */
		look: method(obj({})),
		/** Runs the commands to their end for the files as they are, once more if those change meanwhile. */
		run: method(obj({}), Outcome),
		stop: method(obj({})),
	},
});

/** The commands in force in a folder: its own row's, or the nearest above it in the same repository. */
export function projectOf(
	projects: readonly Project[],
	at: Pick<Live, "machine" | "repository" | "below">,
): Project | undefined {
	return projects
		.filter(
			({ machine, repository, below }) =>
				machine === at.machine &&
				repository === at.repository &&
				(below === "" || below === at.below || at.below.startsWith(`${below}/`)),
		)
		.toSorted((a, b) => b.below.length - a.below.length)[0];
}

/** Whether nothing is lost without `project`: it names no commands, and hides none of a folder above it. */
export function isIdle(project: Project, projects: readonly Project[]): boolean {
	const others = projects.filter(
		({ machine, repository, below }) =>
			machine !== project.machine || repository !== project.repository || below !== project.below,
	);
	return project.commands.length === 0 && project.proposed === null && projectOf(others, project) === undefined;
}

type Found = Place & { readonly machine: MachineId; readonly git: Checkouts };

export function serveKeeper(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Keeper, ({ session }, self) => {
		const store = self.get(ChecksStore, {});
		const proofs = self.get(ProofStore, {});
		const things = self.get(Things, {});
		const machines = self.registry(MachineConnections);
		const runtime = self.registry(ServerRuntime);
		let closed = false;
		const live = self.writable<Live>(NOWHERE);
		const note = (change: Partial<Live>) => {
			if (!closed) live.set({ ...live.value, ...change });
		};

		const find = async (context: Context): Promise<Found> => {
			const at = await runtime.value.host.root((ctx) => locationOf(session, ctx), context);
			if (at === null) throw refused(messages.message("noFolder"));
			const on = await reached({ things, keep: machines.value }, session, at.machine, context);
			if (on === undefined) throw refused(messages.message("unreachable"));
			const git = new Checkouts(on);
			const place = await git.find(at.folder, context);
			if (place === undefined) throw refused(messages.message("noRepository"));
			const { repository, below } = place;
			if (live.value.repository !== repository || live.value.below !== below || live.value.machine !== at.machine)
				note({ machine: at.machine, repository, below, tree: "" });
			return { ...place, machine: at.machine, git };
		};
		const rowOf = async (at: Pick<Live, "machine" | "repository" | "below">, ctx: Context) => {
			const { items } = await store.projects.all.page({}, 500, ctx);
			return projectOf(items, at);
		};
		/** Keeps what is set for a folder, and nothing of one with nothing set. */
		const keep = async (row: Project, ctx: Context) => {
			const { items } = await store.projects.all.page({}, 500, ctx);
			const { machine, repository, below } = row;
			await (isIdle(row, items)
				? store.dropProject({ machine, repository, below }, ctx)
				: store.putProject(row, ctx));
		};
		const lastRun = async (ctx: Context): Promise<Run | null> =>
			(await store.sessions.one.page({ session }, 1, ctx)).items[0]?.run ?? null;
		const folderOf = ({ top }: Found, below: string) => (below === "" ? top : `${top}/${below}`);

		// The files, followed while the object is held and there are points or commands to follow them for.
		let watching: { readonly top: string; readonly stop: (() => Promise<void>) | undefined } | undefined;
		const unwatch = async () => {
			const old = watching;
			watching = undefined;
			await old?.stop?.();
		};
		const follow = async ({ top, git }: Found) => {
			if (watching?.top === top) return;
			await unwatch();
			const stop = await git.watch(top, soon, BACKGROUND_CONTEXT);
			if (closed) await stop?.();
			else watching = { top, stop };
		};
		const look = async (context: Context): Promise<Found | undefined> => {
			try {
				const found = await find(context);
				const { items } = await proofs.lists.one.page({ session }, 1, context);
				const points = items[0]?.points.length ?? 0;
				if (points === 0 && ((await rowOf(found, context))?.commands.length ?? 0) === 0) {
					await unwatch();
					note({ problem: null, tree: "", looked: true });
					return found;
				}
				await follow(found);
				note({ tree: await found.git.fingerprint(found.top, context), problem: null, looked: true });
				return found;
			} catch (error) {
				if (!context.abortSignal?.aborted) note({ tree: "", problem: saidOf(error), looked: true });
				return undefined;
			}
		};
		let looking: Promise<unknown> | undefined;
		let again = false;
		const lookNow = (): void => {
			if (closed) return;
			if (looking !== undefined) {
				again = true;
				return;
			}
			again = false;
			looking = look(BACKGROUND_CONTEXT)
				// Only once this object has ended, and nobody asks any more.
				.catch((error: unknown) => {
					if ((error as { readonly code?: unknown }).code !== "released")
						reportError("checks: looking at the files", error);
				})
				.finally(() => {
					looking = undefined;
					if (again) lookNow();
				});
		};
		let settling: ReturnType<typeof setTimeout> | undefined;
		const soon = () => {
			// While the commands run they write; what they leave is looked at after.
			if (live.value.running !== null) return;
			settling ??= setTimeout(() => {
				settling = undefined;
				lookNow();
			}, SETTLE);
		};
		self.open(
			async () => {
				lookNow();
				return setInterval(soon, LOOK);
			},
			(timer) => {
				closed = true;
				clearInterval(timer);
				clearTimeout(settling);
				void unwatch().catch((error: unknown) => reportError("checks: no longer following the files", error));
			},
		);

		let flight: Promise<Outcome & { readonly tree: string }> | undefined;
		let stopping: AbortController | undefined;
		const once = async (ctx: Ctx<PiRoamPrincipal>): Promise<Outcome & { readonly tree: string }> => {
			const found = await inWords(find(ctx));
			const row = await rowOf(found, ctx);
			if (row === undefined || row.commands.length === 0) return { state: "none", results: [], tree: "" };
			const controller = new AbortController();
			stopping = controller;
			const context = withAbortSignal(controller.signal, ctx);
			let results: Result[] = row.commands.map((command) => ({
				command,
				state: "waiting",
				exit: null,
				output: "",
				took: 0,
			}));
			const put = (at: number, result: Result) => {
				results = results.map((old, each) => (each === at ? result : old));
				note({ running: results });
			};
			note({ running: results });
			try {
				const before = await found.git.fingerprint(found.top, context);
				const folder = folderOf(found, row.below);
				for (const [at, result] of results.entries()) {
					put(at, { ...result, state: "running" });
					put(at, await found.git.command(result.command, folder, context));
				}
				const after = await found.git.fingerprint(found.top, context);
				const tree = before === after ? after : "";
				await store.putRun({ session, run: { tree, results, at: Date.now() } }, ctx);
				note({ tree: after });
				const state = !passes(results) ? "failed" : tree === "" ? "stale" : "passed";
				return { state, results, tree };
			} catch (error) {
				if (controller.signal.aborted) return { state: "stopped", results: [], tree: "" };
				throw error instanceof ProgramError ? refused(messages.message("git", error.message)) : error;
			} finally {
				stopping = undefined;
				note({ running: null });
				soon();
			}
		};
		const run = async (ctx: Ctx<PiRoamPrincipal>): Promise<Outcome> => {
			for (let own = 0; ; ) {
				if (flight === undefined) {
					own++;
					flight = once(ctx).finally(() => {
						flight = undefined;
					});
				}
				const { tree, ...outcome } = await flight;
				if (outcome.state === "none" || outcome.state === "stopped") return outcome;
				const found = await inWords(find(ctx));
				const now = tree === "" ? "" : await inWords(found.git.fingerprint(found.top, ctx));
				if (tree !== "" && now === tree) return outcome;
				if (own >= 2) return outcome.state === "failed" ? outcome : { ...outcome, state: "stale" };
			}
		};

		return {
			live: self.derive([live], ([now]) => now),
			suggested: async (_args, ctx) => {
				const found = await inWords(find(ctx));
				return found.git.suggested(folderOf(found, found.below), ctx);
			},
			use: async ({ commands }, ctx) => {
				const found = await inWords(find(ctx));
				const { machine, repository, below } = (await rowOf(found, ctx)) ?? found;
				await keep({ machine, repository, below, commands, proposed: null }, ctx);
				await look(ctx);
				return null;
			},
			propose: async ({ commands }, ctx) => {
				const found = await inWords(find(ctx));
				const row = await rowOf(found, ctx);
				if (sameCommands(row?.commands ?? [], commands)) return { proposed: null };
				const { machine, repository, below } = row ?? found;
				await store.putProject(
					{ machine, repository, below, commands: row?.commands ?? [], proposed: commands },
					ctx,
				);
				return { proposed: commands };
			},
			dismiss: async (_args, ctx) => {
				const row = await rowOf(await inWords(find(ctx)), ctx);
				if (row !== undefined) await keep({ ...row, proposed: null }, ctx);
				return null;
			},
			standing: async (_args, ctx) => {
				if (flight !== undefined) return "running";
				const found = await inWords(find(ctx));
				const commands = (await rowOf(found, ctx))?.commands ?? [];
				if (commands.length === 0) return "none";
				return standingOf(commands, await lastRun(ctx), await inWords(found.git.fingerprint(found.top, ctx)));
			},
			files: async (_args, ctx) => {
				const found = await inWords(find(ctx));
				const { machine, repository } = found;
				return { machine, repository, tree: await inWords(found.git.fingerprint(found.top, ctx)) };
			},
			base: async (_args, ctx) => {
				const found = await inWords(find(ctx));
				return inWords(found.git.base(found.top, ctx));
			},
			changed: async ({ base }, ctx) => {
				const found = await inWords(find(ctx));
				return inWords(found.git.changed(found.top, base, ctx));
			},
			patch: async (change, ctx) => {
				const found = await inWords(find(ctx));
				return { text: await inWords(found.git.patch(found.top, change, ctx)) };
			},
			filesAt: async ({ commit }, ctx) => {
				const found = await inWords(find(ctx));
				return { tree: await found.git.committed(found.top, commit, ctx) };
			},
			look: async () => {
				lookNow();
				return null;
			},
			run: (_args, ctx) => run(ctx),
			stop: async () => {
				stopping?.abort();
				return null;
			},
		};
	});
}

/**
 * Does something with a session's checks to its end, whoever asked and however long they stay: a page may close at any
 * time, and with none open the object ends with its last caller.
 */
export const toTheEnd = <T>(
	{ host }: Pick<ServerRuntime, "host">,
	session: SessionId,
	does: (keeper: Reference<typeof Keeper>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
): Promise<T> => host.root(async (ctx) => does(await ctx.get(Keeper, { session }), ctx), BACKGROUND_CONTEXT);

export const refused = (message: MessageData) => invalid("args", `checks: ${JSON.stringify(message)}`, { message });

/** Git's refusals as the person reads them. */
async function inWords<T>(work: Promise<T>): Promise<T> {
	try {
		return await work;
	} catch (error) {
		throw error instanceof ProgramError ? refused(messages.message("git", error.message)) : error;
	}
}

/** What went wrong, for a person: a refusal's own message, or the error's words. */
export function saidOf(error: unknown): MessageData {
	if (error instanceof ProgramError) return messages.message("git", error.message);
	const { message } = ((error as { readonly details?: unknown }).details ?? {}) as { readonly message?: MessageData };
	return message ?? messages.message("words", error instanceof Error ? error.message : String(error));
}
