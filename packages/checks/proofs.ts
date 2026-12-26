// The points of each session's work and the tries of each: kept, said anew, proven by a session that had no part in the
// work, and cleared away in their time. Server code of this plugin only: it checks no caller, and acts as the server.
import {
	arr,
	BACKGROUND_CONTEXT,
	type Context,
	type Ctx,
	contribute,
	eq,
	evolveTable,
	type FacetHost,
	int,
	json,
	lt,
	method,
	obj,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	queries,
	query,
	reportError,
	type Self,
	SessionId,
	type Static,
	str,
	Workspace,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { Given, Point, PointStanding, Points, Step } from "./contract.ts";
import { Keeper } from "./keeper.ts";
import { checksPlugin } from "./plugin.ts";
import { cleaned, filesOf, flawOf, KEPT_FOR, masked, pointsNow, resaid, SHELF, tooMany, verdictOf } from "./points.ts";
import { RoundStore } from "./rounds.ts";
import { isOnShelf } from "./shots.ts";
import { reached } from "./where.ts";

/** Read as they are kept: what the session's work should come to. */
const Said = obj({ id: int(), text: str() });
const LIST = {
	session: SessionId,
	points: json(arr(Said), { version: 1 }),
	/** The next point's number: none is given twice. */
	next: int(),
};
const List = obj({ ...LIST, points: arr(Said) });

const TRY = {
	id: str(),
	session: SessionId,
	point: int(),
	at: int(),
	tree: str(),
	by: SessionId,
	/** The agent of its own in that session that tried it, by its conversation (`""`: the session's own). */
	conversation: str({ default: "" }),
	name: str(),
	machine: str(),
	why: str(),
	/** The files its steps' `before` was seen on (`""`: none). */
	before: str(),
	steps: json(arr(Step), { version: 1 }),
};
const Row = obj({ ...TRY, steps: arr(Step) });
type Row = Static<typeof Row>;

/**
 * Who may prove whose points, and the files it began on (`""`: it hasn't read them yet), since `at`. `prover` is a session, or an
 * agent of its own beside a session's work, as `proverOf` names it.
 */
const Leave = obj({ prover: str(), session: SessionId, tree: str(), at: int() });
const proverOf = (by: SessionId, conversation: string): string => (conversation === "" ? by : `${by}/${conversation}`);

const Lists = checksPlugin.table("points", { version: 1, columns: LIST, key: ["session"] });
const { conversation, ...BEFORE } = TRY;
const TriesV1 = checksPlugin.table("tries", {
	version: 1,
	columns: BEFORE,
	key: ["id"],
	indexes: { by_session: ["session"], by_at: ["at"] },
});
const Tries = evolveTable(TriesV1, (t) => t.add("conversation", conversation));
const LeavesV1 = checksPlugin.table("provers", {
	version: 1,
	columns: { prover: str(), session: SessionId, tree: str() },
	key: ["prover"],
	indexes: { by_session: ["session"] },
});
const Leaves = evolveTable(LeavesV1, (t) => t.add("at", int({ default: 0 })));

const ofSession = obj({ session: SessionId });
export const ProofStore = checksPlugin.local("proofs", {
	version: 1,
	params: {},
	members: {
		lists: queries(List, { one: ofSession }),
		tries: queries(Row, { of: ofSession, old: obj({ before: int() }) }),
		leaves: queries(Leave, { one: obj({ prover: str() }), of: ofSession }),
		putList: method(List),
		putTry: method(Row),
		dropTries: method(obj({ ids: arr(str()) })),
		putLeave: method(Leave),
		/** All of a session that is gone, and what `provers` might do for it, but its tries. */
		drop: method(obj({ session: SessionId, provers: arr(str()) })),
		dropLeave: method(obj({ prover: str() })),
	},
});

/** Who proves: another session, or an agent of its own in this one, by its conversation. */
const By = obj({ by: SessionId, conversation: str() });

/** How many of a session's tries are read at once: more are never kept. */
export const TRIES = 100;

/** One session's points: said, read, and proven by the session that was asked to. */
export const Proving = checksPlugin.local("proving", {
	version: 1,
	params: { session: SessionId },
	members: {
		/** `refused`, here and below: why not, in words (`""`: it is done). */
		say: method(obj({ points: Points }), obj({ refused: str() })),
		/** For the files as they are this moment. */
		points: method(obj({}), arr(Point)),
		let: method(By, obj({ refused: str() })),
		/** It is through with them. */
		end: method(By),
		/** `by` reads the points, and from here on proves them for the files it finds. */
		begin: method(By, obj({ refused: str(), points: arr(Point), tree: str() })),
		put: method(
			obj({ by: SessionId, conversation: str(), given: Given }),
			obj({ refused: str(), standing: PointStanding }),
		),
		/** Says of points nobody tried why not, for the agent `conversation` that was to. */
		pass: method(obj({ conversation: str(), points: arr(int()), why: str() })),
	},
});

export function serveProofs(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(ProofStore, (_params, self) => {
		const lists = self.table(Lists);
		const tries = self.table(Tries);
		const leaves = self.table(Leaves);
		return {
			lists: self.queries(
				lists,
				{ map: (row) => ({ ...row }) },
				{ one: ({ session }: { session: SessionId }) => query(Lists).where((row) => eq(row.session, session)) },
			),
			tries: self.queries(
				tries,
				{ map: (row) => ({ ...row }) },
				{
					of: ({ session }: { session: SessionId }) => query(Tries).where((row) => eq(row.session, session)),
					old: ({ before }: { before: number }) => query(Tries).where((row) => lt(row.at, before)),
				},
			),
			leaves: self.queries(
				leaves,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ prover }: { prover: string }) => query(Leaves).where((row) => eq(row.prover, prover)),
					of: ({ session }: { session: SessionId }) => query(Leaves).where((row) => eq(row.session, session)),
				},
			),
			putList: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(lists, row);
					return null;
				}, ctx),
			putTry: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(tries, row);
					return null;
				}, ctx),
			dropTries: ({ ids }, ctx) =>
				self.tx(async (tx) => {
					for (const id of ids) tx.delete(tries, { id });
					return null;
				}, ctx),
			putLeave: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(leaves, row);
					return null;
				}, ctx),
			dropLeave: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(leaves, key);
					return null;
				}, ctx),
			drop: ({ session, provers }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(lists, { session });
					for (const prover of [session, ...provers]) tx.delete(leaves, { prover });
					return null;
				}, ctx),
		};
	});
	host.serve(Proving, ({ session }, self) => {
		const store = self.get(ProofStore, {});
		const rounds = self.get(RoundStore, {});
		const keeper = self.get(Keeper, { session });
		const runtime = self.registry(ServerRuntime);
		const clear = clearerOf(self);
		let last: Promise<unknown> = Promise.resolve();
		const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
			const turn = last.then(run);
			last = turn.catch(() => undefined);
			return turn;
		};
		const listNow = async (ctx: Context) =>
			(await store.lists.one.page({ session }, 1, ctx)).items[0] ?? { session, points: [], next: 1 };
		const triesNow = async (ctx: Context) => (await store.tries.of.page({ session }, TRIES, ctx)).items;
		const now = async (ctx: Context) => {
			const { points } = await listNow(ctx);
			if (points.length === 0) return [];
			const tries = await triesNow(ctx);
			// Never tried, none of it is of any files.
			const { tree } = tries.length === 0 ? { tree: "" } : await keeper.files({}, ctx);
			return pointsNow(points, tries, tree);
		};
		/** Whether it was asked to prove this work: never the agent that did it. */
		const leaveOf = async ({ by, conversation }: Static<typeof By>, ctx: Context) => {
			const prover = proverOf(by, conversation);
			const leave = (await store.leaves.one.page({ prover }, 1, ctx)).items[0];
			return leave?.session === session && prover !== session ? leave : undefined;
		};
		const mendsOf = async (ctx: Context) => (await rounds.rounds.one.page({ session }, 1, ctx)).items[0]?.mends ?? [];
		const nameOf = (by: SessionId, ctx: Ctx<PiRoamPrincipal>) =>
			runtime.value.host.root(
				async (server) => (await server.get(Workspace, { workspace: by })).info.value.name,
				ctx,
			);
		const of = async (by: SessionId, ctx: Ctx<PiRoamPrincipal>) =>
			(await ctx.get(Keeper, { session: by })).files({}, ctx);

		return {
			say: ({ points }, ctx) =>
				inTurn(async () => {
					const old = await listNow(ctx);
					const tries = await triesNow(ctx);
					const said = resaid(old, points, tries);
					if ("refused" in said) return { refused: said.refused };
					await store.putList({ session, points: [...said.points], next: said.next }, ctx);
					const there = new Set(said.points.map(({ id }) => id));
					await clear(
						tries.filter(({ point }) => !there.has(point)),
						ctx,
					);
					await keeper.look({}, ctx);
					return { refused: "" };
				}),
			points: (_args, ctx) => now(ctx),
			let: ({ by, conversation }, ctx) =>
				inTurn(async () => {
					const prover = proverOf(by, conversation);
					if (prover === session) return { refused: NOT_ASKED };
					if ((await listNow(ctx)).points.length === 0) return { refused: "It has no points to prove." };
					const own = by === session ? undefined : (await store.lists.one.page({ session: by }, 1, ctx)).items[0];
					if ((own?.points.length ?? 0) > 0) return { refused: NOT_ASKED };
					await store.putLeave({ prover, session, tree: "", at: Date.now() }, ctx);
					return { refused: "" };
				}),
			end: ({ by, conversation }, ctx) => store.dropLeave({ prover: proverOf(by, conversation) }, ctx),
			begin: (who, ctx) =>
				inTurn(async () => {
					const { by } = who;
					const leave = await leaveOf(who, ctx);
					const no = (refused: string) => ({ refused, points: [], tree: leave?.tree ?? "" });
					if (leave === undefined) return no(NOT_ASKED);
					const [mine, theirs] = [await of(by, ctx), await keeper.files({}, ctx)];
					if (mine.repository !== theirs.repository || mine.machine !== theirs.machine)
						return no("You work in another repository than the work you are to prove.");
					if (leave.tree === "") await store.putLeave({ ...leave, tree: mine.tree }, ctx);
					else if (leave.tree !== mine.tree) return no(CHANGED);
					return { refused: "", points: await now(ctx), tree: mine.tree };
				}),
			put: ({ by, conversation, given: { point, why, steps, before, run, hard } }, ctx) =>
				inTurn(async () => {
					const no = (refused: string) => ({ refused, standing: "untried" as const });
					const leave = await leaveOf({ by, conversation }, ctx);
					if (leave === undefined) return no(NOT_ASKED);
					if (leave.tree === "") return no("Read the points first.");
					const { points } = await listNow(ctx);
					if (!points.some(({ id }) => id === point)) return no(`There is no point ${point}.`);
					const files = await of(by, ctx);
					if (files.tree !== leave.tree) return no(CHANGED);
					if (!filesOf(steps).every((path) => isOnShelf(path, session, SHELF)))
						return no("Those pictures aren't kept here.");
					const was =
						before === ""
							? null
							: (await (await ctx.get(Keeper, { session: by })).filesAt({ commit: before }, ctx)).tree;
					// An agent of ours has nothing but the app's own record to go by: what it says it saw is checked against that.
					if (conversation !== "" && run === "" && steps.length > 0) return no(NOT_DRIVEN);
					if (conversation !== "" && !hard && verdictOf({ why, steps }) === "proven") return no(TOO_EASY);
					const flaw = flawOf(
						{ why, steps },
						{
							tree: files.tree,
							before: was === "" ? undefined : was,
							mends: (await mendsOf(ctx)).includes(point),
						},
					);
					if (flaw !== "") return no(flaw);
					const row: Row = {
						id: crypto.randomUUID(),
						session,
						point,
						at: Date.now(),
						tree: files.tree,
						by,
						conversation,
						name: await nameOf(by, ctx),
						machine: files.machine,
						why: masked(why),
						before: was ?? "",
						steps: cleaned(steps),
					};
					await store.putTry(row, ctx);
					await clear(tooMany((await triesNow(ctx)).filter((one) => one.point === point)), ctx);
					return { refused: "", standing: (await now(ctx)).find(({ id }) => id === point)?.standing ?? "untried" };
				}),
			pass: ({ conversation, points: ids, why }, ctx) =>
				inTurn(async () => {
					const { points } = await listNow(ctx);
					const { tree, machine } = await keeper.files({}, ctx);
					const name = await nameOf(session, ctx);
					for (const { id } of points.filter((one) => ids.includes(one.id))) {
						const row = { session, point: id, at: Date.now(), tree, by: session, conversation, name, machine };
						await store.putTry({ ...row, id: crypto.randomUUID(), why: masked(why), before: "", steps: [] }, ctx);
						await clear(tooMany((await triesNow(ctx)).filter((one) => one.point === id)), ctx);
					}
					return null;
				}),
		};
	});
	contribute(host, checksPlugin.id("proofs-kept"), (self) => {
		const store = self.get(ProofStore, {});
		const runtime = self.registry(ServerRuntime);
		const clear = clearerOf(self);
		const sweep = () =>
			void runtime.value.host
				.root(async (ctx) => {
					const { items } = await store.tries.old.page({ before: Date.now() - KEPT_FOR }, TRIES, ctx);
					await clear(items, ctx);
				}, BACKGROUND_CONTEXT)
				.catch((error: unknown) => reportError("checks: clearing old proofs", error));
		self.open(
			async () => {
				sweep();
				return setInterval(sweep, SWEEP);
			},
			(timer) => clearInterval(timer),
		);
		self.contribute(SessionRemoved, async (session, ctx) => {
			await clear((await store.tries.of.page({ session }, TRIES, ctx)).items, ctx);
			const { items } = await store.leaves.of.page({ session }, TRIES, ctx);
			await store.drop({ session, provers: items.map(({ prover }) => prover) }, ctx);
		});
	});
}

const SWEEP = 6 * 60 * 60_000;
export const NOT_ASKED =
	"Who did the work can't prove it, and only a session asked to prove it can: say your points and leave the rest.";
const NOT_DRIVEN =
	"Take each step from a run of the app: give the `run` it was in and its number there as `n`. Your own words and files are no proof.";
const TOO_EASY =
	"That is only the easy way. Look at the change for where this point could break, try just that in the app, and mark that step `against: true`.";
const CHANGED =
	"The files aren't those you began on, so what you saw is of no one state. Put them back as they were (what the app wrote, if git doesn't ignore it) and go on. Whoever proves changes nothing.";

/** Clears tries away, and their pictures with them where their machine can be reached. */
function clearerOf(self: Pick<Self<PiRoamPrincipal>, "get" | "registry">) {
	const store = self.get(ProofStore, {});
	const things = self.get(Things, {});
	const machines = self.registry(MachineConnections);
	return async (tries: readonly Pick<Row, "id" | "session" | "machine" | "steps">[], ctx: Context): Promise<void> => {
		for (const { session, machine, steps } of tries) {
			const paths = filesOf(steps).filter((path) => isOnShelf(path, session, SHELF));
			if (paths.length === 0) continue;
			try {
				const on = { things, keep: machines.value };
				const env =
					(await reached(on, session, machine as MachineId, ctx)) ??
					(await reached(on, PI_WORKSPACE, machine as MachineId, ctx));
				if (env !== undefined) for (const path of paths) await env.remove(path, { force: true }, ctx);
			} catch (error) {
				reportError(`checks: clearing pictures on ${machine}`, error);
			}
		}
		if (tries.length > 0) await store.dropTries({ ids: tries.map(({ id }) => id) }, ctx);
	};
}
