// The apps that run for sessions: one for each machine at a time, each held here from its start to its end, however long
// a caller stays. The driving itself is the program's on the machine (`hands/`), which ends with the command that this
// holds: when a run is stopped, when the plugin is loaded anew, and when Pi is gone.
import {
	BACKGROUND_CONTEXT,
	type Context,
	type Ctx,
	type FacetHost,
	invalid,
	method,
	nullable,
	obj,
	type PiRoamPrincipal,
	reportError,
	SessionId,
	str,
	untilAborted,
	uuidv7,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { Begin, type Doctor, Found, type Plan, Run, Started, Steps, Used } from "./contract.ts";
import { found, type Seen, worthReading } from "./find.ts";
import type { Spec } from "./hands/shapes.ts";
import { type Machine, machineOf, type Place, placeOf, told } from "./machine.ts";
import { drivePlugin } from "./plugin.ts";
import { DriveStore } from "./store.ts";
import { ProgramError, run } from "./where.ts";

/** Without a step for so long, and in all, a run ends by itself (ms). */
const IDLE = 10 * 60_000;
const LONG = 60 * 60_000;
const KEPT_FOR = 14 * 24 * 60 * 60_000;
/** The longest a round of steps, and an end with its film, may take (s). */
const STEPS = 15 * 60;
const ENDS = 180;

const ofSession = obj({ session: SessionId });

/** Every run of this Pi. It is held for the plugin's life. */
export const Hands = drivePlugin.local("hands", {
	version: 1,
	params: {},
	members: {
		find: method(ofSession, Found),
		/** `conversation`: whose turn's end is the run's end, `""` for a caller that ends it itself. */
		start: method(obj({ session: SessionId, conversation: str(), begin: Begin }), Started),
		use: method(obj({ session: SessionId, steps: Steps }), Used),
		record: method(obj({ session: SessionId, run: str() }), nullable(Run)),
		stop: method(ofSession, nullable(Run)),
		/** What `conversation` began ends; `""`: what any of the session's did. */
		ended: method(obj({ session: SessionId, conversation: str() })),
	},
});

type Going = {
	readonly run: string;
	readonly session: SessionId;
	readonly conversation: string;
	readonly machine: MachineId;
	readonly from: number;
	readonly stop: AbortController;
	on?: Machine;
	kept: string;
	ready: boolean;
	/** Settles once its command ended and nothing of it is left. */
	over: Promise<unknown>;
};
type Said =
	| { readonly doing: string }
	| { readonly ready: Doctor; readonly screen: string[] }
	| { readonly failed: string }
	| { readonly over: unknown };

export function serveHands(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Hands, (_params, self) => {
		const store = self.get(DriveStore, {});
		const things = self.get(Things, {});
		const machines = self.registry(MachineConnections);
		const runtime = self.registry(ServerRuntime);
		const all = new Map<SessionId, Going>();
		let closed = false;
		const reach = () => ({ things, keep: machines.value });
		const asServer = <T>(does: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>, context: Context = BACKGROUND_CONTEXT) =>
			runtime.value.host.root(does, context);

		self.onLive(async (ctx) => {
			// What a crash cut off: its programs, folders and pages are cleared away before anything new begins.
			const { items } = await store.runs.open.page({}, 200, ctx);
			for (const { machine, session } of new Map(items.map((row) => [row.machine, row])).values()) {
				try {
					const on = await machineOf(reach(), session, machine, ctx);
					await told(on, ["sweep", on.runs], ENDS, ctx);
				} catch (error) {
					if (ctx.abortSignal?.aborted) return;
					// The machine may be off, or gone; the next start there sweeps too.
					reportError("drive: clearing away what was cut off", error);
				}
			}
			for (const row of items) if (!all.has(row.session)) await store.putRun({ ...row, open: false }, ctx);
			await untilAborted(ctx);
		});
		self.open(
			async () => all,
			(open) => {
				closed = true;
				for (const { stop } of open.values()) stop.abort();
			},
		);

		const recordAt = async (on: Machine, kept: string, context: Context): Promise<Run | null> => {
			const text = await on.env.readTextFile(`${kept}/record.json`, context);
			return text.ok ? (JSON.parse(text.value) as Run) : null;
		};
		const seenIn = async (on: Machine, { folder }: Place, context: Context): Promise<Seen> => {
			const listed = await run(
				on.env,
				[
					"/bin/sh",
					"-c",
					'git ls-files -co --exclude-standard 2>/dev/null || find . -type f -maxdepth 4 -not -path "*/node_modules/*" -not -path "*/.git/*" | sed "s|^./||"; for each in node_modules .venv/bin/python venv/bin/python; do [ -e "$each" ] && echo "$each"; done; true',
				],
				{ cwd: folder, timeout: 30, env: { LC_ALL: "C" } },
				context,
			);
			const names = listed.out.split("\n").filter((name) => name !== "");
			const texts = await Promise.all(
				worthReading(names).map(async (name) => {
					const text = await on.env.readTextFile(`${folder}/${name}`, context);
					return [name, text.ok ? text.value.slice(0, 60_000) : ""] as const;
				}),
			);
			return { names: new Set(names), texts: new Map(texts) };
		};
		const workedAt = async ({ machine, repository, below }: Place, ctx: Context) =>
			(await store.plans.of.page({ machine, repository, below }, 1, ctx)).items[0];

		const find = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<Found> => {
			const place = await asServer((server) => placeOf(session, server, reach()), ctx);
			const on = await machineOf(reach(), session, place.machine, ctx);
			const [worked, seen, able] = await Promise.all([
				workedAt(place, ctx),
				seenIn(on, place, ctx),
				told(on, ["able"], 30, ctx),
			]);
			return {
				worked: worked === undefined ? null : { plan: worked.plan, at: worked.at },
				...found(seen),
				missing: JSON.parse(able) as string[],
			};
		};

		/** Ends a run and answers all of it. */
		const end = async (going: Going, context: Context): Promise<Run | null> => {
			const { on, kept, stop } = going;
			let record: Run | null = null;
			if (on !== undefined && going.ready)
				record = await told(on, ["say", kept, '{"stop":true}'], ENDS, context).then(
					(text) => JSON.parse(text) as Run,
					() => null,
				);
			if (record === null) stop.abort();
			await going.over;
			return record ?? (on === undefined ? null : recordAt(on, kept, context));
		};

		const start = async (
			{ session, conversation, begin }: { session: SessionId; conversation: string; begin: Begin },
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<Started> => {
			const place = await asServer((server) => placeOf(session, server, reach()), ctx);
			const before = all.get(session);
			if (before !== undefined) await end(before, ctx);
			const other = [...all.values()].find(({ machine }) => machine === place.machine);
			if (other !== undefined) {
				const minutes = Math.max(1, Math.round((Date.now() - other.from) / 60_000));
				const whose = other.session === session ? "This session" : "Another session";
				return {
					kind: "busy",
					why: `${whose} has an app running on this machine, for ${minutes} min now. One runs at a time, so that the machine keeps up: go on with something else and try again.`,
				};
			}
			const from = Date.now();
			const going: Going = {
				run: uuidv7(),
				session,
				conversation,
				machine: place.machine,
				from,
				stop: new AbortController(),
				kept: "",
				ready: false,
				over: Promise.resolve(),
			};
			all.set(session, going);
			const isLeft = () => going.stop.abort();
			ctx.abortSignal?.addEventListener("abort", isLeft, { once: true });
			const forget = () => {
				if (all.get(session) === going) all.delete(session);
			};
			try {
				const context = withAbortSignal(going.stop.signal, BACKGROUND_CONTEXT);
				const on = await machineOf(reach(), session, place.machine, context);
				going.on = on;
				await told(on, ["sweep", on.runs], ENDS, context);
				await store.forget({ session, at: from - KEPT_FOR }, context);
				const plan =
					begin.plan ??
					(await workedAt(place, context))?.plan ??
					found(await seenIn(on, place, context)).plans[0]?.plan;
				if (plan === undefined) {
					forget();
					return {
						kind: "failed",
						run: "",
						why: "Nothing here says how it starts. Read the project and give a `plan`.",
					};
				}
				const kept = `${on.runs}/${going.run}`;
				going.kept = kept;
				const spec: Spec = {
					run: going.run,
					kept,
					folder: place.folder,
					plan,
					at: begin.at ?? "",
					size: begin.size ?? "phone",
					theme: begin.theme ?? "light",
					hidden: [...on.hidden],
					idle: IDLE,
					long: LONG,
				};
				const made = await on.env.createDir(kept, { recursive: true }, context);
				if (!made.ok) throw new ProgramError(made.error.message);
				await on.env.writeFile(`${kept}/spec.json`, JSON.stringify(spec), context);
				const row = { run: going.run, session, machine: place.machine, kept, at: from };
				await store.putRun({ ...row, open: true }, context);

				const said = Promise.withResolvers<Said>();
				let rest = "";
				going.over = on.env
					.exec(
						[...on.program, "front", kept],
						{
							cwd: "/",
							onOutput: (text, _context, { stream }) => {
								if (stream === "stderr") return;
								const lines = (rest + text).split("\n");
								rest = lines.pop() ?? "";
								for (const line of lines.filter((one) => one.startsWith("{"))) {
									const words = JSON.parse(line) as Said;
									if ("ready" in words || "failed" in words) said.resolve(words);
								}
							},
						},
						context,
					)
					.then(async (done) => {
						said.resolve({ failed: done.ok ? "It ended before it was ready." : done.error.message });
						// Stopped hard, the run behind it still clears up: only then is it over, and another may begin.
						for (let looks = 0; looks < 100; looks++) {
							const there = await on.env.exists(`${kept}/alive.json`, BACKGROUND_CONTEXT);
							if (!there.ok || !there.value) break;
							await new Promise((resolve) => setTimeout(resolve, 150));
						}
						forget();
						// Pi stops, or this plugin is loaded anew: the row stays open, and the next start looks after it.
						if (!closed) await store.putRun({ ...row, open: false }, BACKGROUND_CONTEXT);
					})
					.catch((error: unknown) => {
						forget();
						if (!closed && (error as { readonly code?: unknown }).code !== "released")
							reportError("drive: a run", error);
					});
				const words = await said.promise;
				if (!("ready" in words)) {
					await going.over;
					ctx.abortSignal?.throwIfAborted();
					return { kind: "failed", run: going.run, why: "failed" in words ? words.failed : "It ended." };
				}
				going.ready = true;
				await store.keepPlan(
					{
						machine: place.machine,
						repository: place.repository,
						below: place.below,
						plan: known(plan),
						at: from,
					},
					ctx,
				);
				return { kind: "ready", run: going.run, doctor: words.ready, plan, screen: words.screen };
			} catch (error) {
				going.stop.abort();
				await going.over;
				forget();
				throw error;
			} finally {
				ctx.abortSignal?.removeEventListener("abort", isLeft);
			}
		};

		return {
			find: ({ session }, ctx) => inWords(find(session, ctx)),
			start: (asked, ctx) => inWords(start(asked, ctx)),
			use: async ({ session, steps }, ctx) => {
				const going = all.get(session);
				if (going?.on === undefined || !going.ready)
					return { kind: "none", why: "No app of this session runs. Start one." };
				try {
					const text = await told(going.on, ["say", going.kept, JSON.stringify({ steps })], STEPS, ctx);
					const answer = JSON.parse(text) as { error: string } | { steps: []; screen: string[] };
					if ("error" in answer) return { kind: "none", why: answer.error };
					return { kind: "used", ...answer };
				} catch (error) {
					ctx.abortSignal?.throwIfAborted();
					const why = error instanceof Error ? error.message : String(error);
					return {
						kind: "none",
						why: `The app has ended (${why}). What was done is kept; start it again to go on.`,
					};
				}
			},
			record: async ({ session, run: id }, ctx) => {
				const { items } = await store.runs.of.page({ session }, 100, ctx);
				const row = id === "" ? items[0] : items.find((one) => one.run === id);
				if (row === undefined) return null;
				return inWords(machineOf(reach(), session, row.machine, ctx).then((on) => recordAt(on, row.kept, ctx)));
			},
			stop: async ({ session }) => {
				const going = all.get(session);
				return going === undefined ? null : end(going, BACKGROUND_CONTEXT);
			},
			ended: async ({ session, conversation }) => {
				const going = all.get(session);
				if (going === undefined || going.conversation === "") return null;
				if (conversation === "" || conversation === going.conversation) await end(going, BACKGROUND_CONTEXT);
				return null;
			},
		};
	});
}

/** A plan as it is kept: settings an agent made up belong to it, whatever looks like a real secret doesn't. */
const known = (plan: Plan): Plan => ({
	...plan,
	env: Object.fromEntries(
		Object.entries(plan.env).filter(([, value]) => !/^(sk|pk|ghp|gho|xox[abps]|AKIA|eyJ)[-_\w]{12,}/.test(value)),
	),
});

/** What the machine refused, as a refusal its reader can go on with. */
async function inWords<T>(work: Promise<T>): Promise<T> {
	try {
		return await work;
	} catch (error) {
		throw error instanceof ProgramError ? invalid("args", `drive: ${error.message}`) : error;
	}
}
