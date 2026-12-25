// What runs the automations: looks at the clock, takes what is due, gives its session the prompt and sees how it went.
// A run is stored as taken before it begins, and every step after that can be done again: a stop of the server or a
// reload of the plugin between two of them loses nothing and does nothing twice. Server code of this plugin only: it
// checks no caller, and acts as the server.
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	contribute,
	type FacetHost,
	isChordError,
	method,
	obj,
	type PiRoamPrincipal,
	reportError,
	sessionOf,
	ThingPlace,
	untilAborted,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { callerKey, makeWorkspace, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionControl, type SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { AutomationId, SaidEntry } from "./contract.ts";
import { inWords } from "./messages.ts";
import { automationsPlugin } from "./plugin.ts";
import { BEGINS_WITHIN, ENDS_WITHIN, type How, isDue } from "./rules.ts";
import { sessionName, told } from "./said.ts";
import { type Row, Store } from "./store.ts";

/** How often the clock is looked at. */
const LOOK = Number(process.env.AUTOMATIONS_LOOK_MS ?? 5_000);
/** How many are looked at in one go: the rest come in the next. */
const AT_ONCE = 100;

export const Keeper = automationsPlugin.local("keeper", {
	version: 1,
	params: {},
	members: {
		/** Sees to all there is to do now. */
		look: method(obj({})),
		/** Sees to one automation. */
		step: method(obj({ thing: AutomationId })),
	},
});

/** Something about the automation itself: trying again won't help. */
class Hopeless extends Error {}

export function serveKeeper(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Keeper, (_params, self) => {
		const store = self.get(Store, {});
		const things = self.get(Things, {});
		const runtime = self.registry(ServerRuntime);
		/** One step at a time for each. */
		const busy = new Set<AutomationId>();

		const rowOf = async (thing: AutomationId, ctx: Ctx<PiRoamPrincipal>): Promise<Row | undefined> =>
			(await store.rows.one.page({ thing }, 1, ctx)).items[0];

		/** Where it lives; `undefined` while it is archived, or gone. */
		const placeOf = async (thing: AutomationId, ctx: Ctx<PiRoamPrincipal>): Promise<WorkspaceId | undefined> => {
			try {
				const place = await ctx.get(ThingPlace, { thing });
				const { value } = place.workspace;
				place.release();
				return value;
			} catch (error) {
				if (isChordError(error, "forbidden")) return undefined;
				throw error;
			}
		};
		const isLive = async (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
			(await things.archivedOf({ workspaces: [session] }, ctx))[0]?.archived === false;
		const kindOf = async (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
			(await ctx.get(Workspace, { workspace })).info.value.kind;

		/** The run's own session: the one made for it before a stop of the server, or a new one. */
		const newSession = async (
			{ person, now: { zone, last } }: Row,
			{ name, project, at }: { readonly name: string; readonly project: WorkspaceId; readonly at: number },
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<WorkspaceId> => {
			const called = sessionName(name, zone, { at });
			const children = await (await ctx.get(Workspace, { workspace: project })).children.watch(ctx);
			const made = children.value.rows.find(
				(row) => row.kind === SessionWorkspace.name && row.name === called && row.workspace !== last?.session,
			);
			await children.stop();
			if (made !== undefined) return made.workspace;
			if ((await nearestDefaults(project, ctx)).model === null) throw new Hopeless(inWords("noModel"));
			// Theirs who made the automation, while they are let in there.
			const theirs =
				person !== null &&
				(await things.answerOf(
					{ workspace: project, thing: project, callerKey: callerKey({ kind: "person", person, name: "" }) },
					ctx,
				)) !== null;
			const { workspace } = await makeWorkspace(
				things,
				SessionWorkspace,
				{
					workspace: project,
					name: called,
					input: theirs ? {} : { shared: true },
					by: theirs ? { kind: "person", person } : { kind: "plugin", plugin: automationsPlugin.name },
				},
				ctx,
			);
			return workspace;
		};

		/** Gives the run taken its session and the prompt. Done again after a stop, it is still one session and one message. */
		const begin = async (row: Row, now: number, ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			const { thing } = row;
			const { running, zone, prompt } = row.now;
			if (running === null) return;
			const { id, at, due, late } = running;
			let { session } = running;
			const name = (await things.nameOf({ thing }, ctx)) ?? inWords("automation");
			if (session === null) {
				const place = await placeOf(thing, ctx);
				if (place === undefined) throw new Hopeless(inWords("noPlace"));
				const own = (await kindOf(place, ctx)) === SessionWorkspace.name;
				session = own ? place : await newSession(row, { name, project: place, at }, ctx);
				await store.begunIn({ thing, id, session }, ctx);
			}
			// Quiet in a session it comes back to: one made for this run is there to say what came of it.
			const quiet = row.now.quiet && (await placeOf(thing, ctx)) === session;
			if (!(await isLive(session, ctx))) throw new Hopeless(inWords("noSession"));
			await (await ctx.get(SessionControl, { session: sessionOf(session) })).send(
				{
					text: told(name, prompt, zone, running, quiet),
					author: { kind: "plugin", plugin: automationsPlugin.name, name },
					entry: {
						kind: SaidEntry.kind,
						data: { name, prompt, due, late, ...(quiet ? { quiet: { thing, id } } : {}) },
					},
					requestId: id,
					whenBusy: "followUp",
				},
				ctx,
			);
			await store.sent({ thing, id, at: now }, ctx);
		};

		/** How the run under way went; `undefined` while it goes on. */
		const outcome = async (
			{ session, at, nothing }: { readonly session: WorkspaceId; readonly at: number; readonly nothing: boolean },
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<{ readonly how: How; readonly why: string } | undefined> => {
			if (!(await isLive(session, ctx))) return { how: "stopped", why: inWords("noSession") };
			const control = await ctx.get(SessionControl, { session: sessionOf(session) });
			const { state, answers } = await control.answer({ entries: 100 }, ctx);
			if (state === "working") return undefined;
			const since = answers.filter((answer) => answer.at >= at);
			const own = since.some(({ author }) => author?.kind === "plugin" && author.plugin === automationsPlugin.name);
			if (own) return { how: "done", why: "" };
			const [facts] = await things.factsOf({ rows: [session] }, ctx);
			const summary = facts?.summary as Partial<SessionSummary> | null | undefined;
			// The session's row is a moment behind its worker.
			if (summary?.run === "busy") return undefined;
			if (summary?.run === "failed") return { how: "failed", why: summary.reason ?? inWords("noAnswer") };
			if (summary?.run === "stopped") return { how: "stopped", why: "" };
			// It said so itself: that no answer came is what a quiet run is for.
			if (nothing) return { how: "done", why: "" };
			// Someone wrote to it before it was done, and it answered them.
			return since.length > 0 ? { how: "done", why: "" } : { how: "failed", why: inWords("noAnswer") };
		};

		const step = async (thing: AutomationId, ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			let row = await rowOf(thing, ctx);
			if (row === undefined) return;
			const now = Date.now();
			if (row.now.running === null) {
				// In an archived session or project it waits, and runs once when that is back.
				if (!isDue(row.now, now) || (await placeOf(thing, ctx)) === undefined) return;
				await store.take({ thing, id: `${thing}:${now}`, at: now, byHand: false }, ctx);
				row = await rowOf(thing, ctx);
			}
			const running = row?.now.running;
			if (row === undefined || running === null || running === undefined) return;
			const { id, at, session, sent, nothing } = running;
			const end = (how: How, why: string) => store.end({ thing, id, how, why: why.slice(0, 500) }, ctx);
			if (sent === null) {
				try {
					await begin(row, now, ctx);
				} catch (error) {
					const hopeless = error instanceof Hopeless || isChordError(error, "invalid");
					// Anything else may pass, such as a worker that didn't start: tried again at the next look.
					if (!hopeless && now - at < BEGINS_WITHIN) throw error;
					await end("failed", error instanceof Error ? error.message : String(error));
				}
				return;
			}
			if (session === null) return;
			const went = await outcome({ session, at, nothing: nothing !== null }, ctx).catch((error: unknown) => {
				if (now - sent < ENDS_WITHIN) throw error;
				return undefined;
			});
			if (went !== undefined) await end(went.how, went.why);
			else if (now - sent >= ENDS_WITHIN) await end("failed", inWords("neverEnded"));
		};
		/** To its end, whoever asked: a page may close and the plugin may be on its way out. */
		const stepAlone = async (thing: AutomationId) => {
			if (busy.has(thing)) return;
			busy.add(thing);
			try {
				await runtime.value.host.root((ctx) => step(thing, ctx), BACKGROUND_CONTEXT);
			} catch (error) {
				reportError(`automations: ${thing}`, error);
			} finally {
				busy.delete(thing);
			}
		};
		return {
			look: async (_args, ctx) => {
				const { items } = await store.rows.awake.page({ at: Date.now() }, AT_ONCE, ctx);
				await Promise.all(items.map(({ thing }) => stepAlone(thing)));
				return null;
			},
			step: async ({ thing }) => {
				await stepAlone(thing);
				return null;
			},
		};
	});
	contribute(host, automationsPlugin.id("clock"), (self) => {
		const runtime = self.registry(ServerRuntime);
		// Held for as long as the plugin runs: with no page open nothing else keeps it.
		const keeper = self.get(Keeper, {});
		self.onLive(async (ctx) => {
			const looks = new Set<Promise<void>>();
			// A slow one holds up neither the others nor the next look.
			const look = () => {
				const looking = runtime.value.host
					.root(async (server) => void (await keeper.look({}, server)), BACKGROUND_CONTEXT)
					.catch((error: unknown) => reportError("automations: looking at the clock", error))
					.finally(() => looks.delete(looking));
				looks.add(looking);
			};
			look();
			const timer = setInterval(look, LOOK);
			await untilAborted(ctx).catch(() => undefined);
			clearInterval(timer);
			await Promise.all(looks);
		});
		return {};
	});
}
