// The points of each session's work and the tries of each: kept, said anew, proven by a session that had no part in the
// work, and cleared away in their time. Server code of this plugin only: it checks no caller, and acts as the server.
import {
	arr,
	BACKGROUND_CONTEXT,
	type Context,
	type Ctx,
	contribute,
	eq,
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
import { cleaned, filesOf, flawOf, KEPT_FOR, masked, pointsNow, resaid, SHELF, tooMany } from "./points.ts";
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
	name: str(),
	machine: str(),
	why: str(),
	/** The files its steps' `before` was seen on (`""`: none). */
	before: str(),
	steps: json(arr(Step), { version: 1 }),
};
const Row = obj({ ...TRY, steps: arr(Step) });
type Row = Static<typeof Row>;

/** Who may prove whose points, and the files it began on (`""`: it hasn't read them yet). */
const Leave = obj({ prover: SessionId, session: SessionId, tree: str() });

const Lists = checksPlugin.table("points", { version: 1, columns: LIST, key: ["session"] });
const Tries = checksPlugin.table("tries", {
	version: 1,
	columns: TRY,
	key: ["id"],
	indexes: { by_session: ["session"], by_at: ["at"] },
});
const Leaves = checksPlugin.table("provers", {
	version: 1,
	columns: { prover: SessionId, session: SessionId, tree: str() },
	key: ["prover"],
	indexes: { by_session: ["session"] },
});

const ofSession = obj({ session: SessionId });
export const ProofStore = checksPlugin.local("proofs", {
	version: 1,
	params: {},
	members: {
		lists: queries(List, { one: ofSession }),
		tries: queries(Row, { of: ofSession, old: obj({ before: int() }) }),
		leaves: queries(Leave, { one: obj({ prover: SessionId }), of: ofSession }),
		putList: method(List),
		putTry: method(Row),
		dropTries: method(obj({ ids: arr(str()) })),
		putLeave: method(Leave),
		/** All of a session that is gone, and what `provers` might do for it, but its tries. */
		drop: method(obj({ session: SessionId, provers: arr(SessionId) })),
	},
});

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
		let: method(obj({ by: SessionId }), obj({ refused: str() })),
		/** `by` reads the points, and from here on proves them for the files it finds. */
		begin: method(obj({ by: SessionId }), obj({ refused: str(), points: arr(Point) })),
		put: method(obj({ by: SessionId, given: Given }), obj({ refused: str(), standing: PointStanding })),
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
					one: ({ prover }: { prover: SessionId }) => query(Leaves).where((row) => eq(row.prover, prover)),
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
		/** Whether `by` was asked to prove this work; else why it can't. */
		const leaveOf = async (by: SessionId, ctx: Context) => {
			const leave = (await store.leaves.one.page({ prover: by }, 1, ctx)).items[0];
			return leave?.session === session && by !== session ? leave : undefined;
		};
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
			let: ({ by }, ctx) =>
				inTurn(async () => {
					if (by === session) return { refused: NOT_ASKED };
					if ((await listNow(ctx)).points.length === 0) return { refused: "It has no points to prove." };
					const own = (await store.lists.one.page({ session: by }, 1, ctx)).items[0];
					if ((own?.points.length ?? 0) > 0) return { refused: NOT_ASKED };
					await store.putLeave({ prover: by, session, tree: "" }, ctx);
					return { refused: "" };
				}),
			begin: ({ by }, ctx) =>
				inTurn(async () => {
					const leave = await leaveOf(by, ctx);
					if (leave === undefined) return { refused: NOT_ASKED, points: [] };
					const [mine, theirs] = [await of(by, ctx), await keeper.files({}, ctx)];
					if (mine.repository !== theirs.repository || mine.machine !== theirs.machine)
						return { refused: "You work in another repository than the work you are to prove.", points: [] };
					if (leave.tree === "") await store.putLeave({ ...leave, tree: mine.tree }, ctx);
					else if (leave.tree !== mine.tree) return { refused: CHANGED, points: [] };
					return { refused: "", points: await now(ctx) };
				}),
			put: ({ by, given: { point, why, steps, before } }, ctx) =>
				inTurn(async () => {
					const no = (refused: string) => ({ refused, standing: "untried" as const });
					const leave = await leaveOf(by, ctx);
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
					const flaw = flawOf({ why, steps }, { tree: files.tree, before: was === "" ? undefined : was });
					if (flaw !== "") return no(flaw);
					const row: Row = {
						id: crypto.randomUUID(),
						session,
						point,
						at: Date.now(),
						tree: files.tree,
						by,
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
