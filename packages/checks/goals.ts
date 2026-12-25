// A session's goal: when a turn of its agent ends the checks run, and while they fail the agent gets what they said and
// goes on. One step after another in each session. Server code of this plugin only: it checks no caller.
import {
	BACKGROUND_CONTEXT,
	bool,
	type Ctx,
	contribute,
	type FacetHost,
	int,
	method,
	nullable,
	obj,
	PersonId,
	type PiRoamPrincipal,
	reportError,
	SessionId,
	str,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { type Goal, type Said, SaidEntry } from "./contract.ts";
import { isIdle, Keeper, projectOf, refused, saidOf } from "./keeper.ts";
import { messages } from "./messages.ts";
import { checksPlugin } from "./plugin.ts";
import { afterFailure, failureOf } from "./rules.ts";
import { aimed, failedAgain, kept } from "./said.ts";
import { ChecksStore } from "./store.ts";
import { agentOf } from "./where.ts";

const By = nullable(obj({ person: PersonId, name: str() }));

export const Goals = checksPlugin.local("goals", {
	version: 1,
	params: { session: SessionId },
	members: {
		/** `by`: the person whose words they are. */
		aim: method(obj({ text: str(), rounds: int(), by: By })),
		stop: method(obj({})),
		ended: method(obj({ failed: nullable(str()), stopped: bool() })),
	},
});

const TURN_ENDED = { failed: null, stopped: false } as const;

/** Tells a session's goal that a turn ended, behind the caller's answer, held to the end of what follows from it. */
export function turnEnded(
	{ host }: Pick<ServerRuntime, "host">,
	session: SessionId,
	how: { readonly failed: string | null; readonly stopped: boolean } = TURN_ENDED,
): void {
	void host
		.root(async (ctx) => void (await (await ctx.get(Goals, { session })).ended(how, ctx)), BACKGROUND_CONTEXT)
		.catch((error: unknown) => reportError("checks: after a turn", error));
}

export function serveGoals(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Goals, ({ session }, self) => {
		const store = self.get(ChecksStore, {});
		const keeper = self.get(Keeper, { session });
		const runtime = self.registry(ServerRuntime);
		let last: Promise<unknown> = Promise.resolve();
		const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
			const turn = last.then(run);
			last = turn.catch(() => undefined);
			return turn;
		};
		const goalNow = async (ctx: Ctx<PiRoamPrincipal>) =>
			(await store.sessions.one.page({ session }, 1, ctx)).items[0]?.goal ?? null;
		const goingNow = async (ctx: Ctx<PiRoamPrincipal>) => {
			const goal = await goalNow(ctx);
			return goal?.over === "" ? goal : undefined;
		};
		const put = (goal: Goal, ctx: Ctx<PiRoamPrincipal>) => store.putGoal({ session, goal }, ctx);
		/** Whether its agent, or one it sent off and waits for, is at work: its turn isn't the last word then. */
		const works = (ctx: Ctx<PiRoamPrincipal>) =>
			runtime.value.host.root(async (server) => {
				const { state } = await (await server.get(SessionControl, { session })).answer({}, server);
				if (state === "working") return true;
				const subagents = await (await agentOf(session, server)).subagents.watch(server);
				const { rows } = subagents.value;
				await subagents.stop();
				return rows.some(({ run }) => run.kind === "busy");
			}, ctx);
		const say = (goal: Goal, kind: Said["kind"], text: string, ctx: Ctx<PiRoamPrincipal>) =>
			runtime.value.host.root(async (server) => {
				const said: Said = { kind, text: goal.text, round: goal.round, of: goal.rounds };
				await (await server.get(SessionControl, { session })).send(
					{
						text,
						author:
							kind === "aim" && goal.by !== null
								? { kind: "person", ...goal.by }
								: { kind: "plugin", plugin: checksPlugin.name, name: "Checks" },
						requestId: crypto.randomUUID(),
						whenBusy: "followUp",
						entry: { kind: SaidEntry.kind, data: said },
					},
					server,
				);
			}, ctx);

		const ended = async (
			{ failed, stopped }: { readonly failed: string | null; readonly stopped: boolean },
			ctx: Ctx<PiRoamPrincipal>,
		) => {
			const goal = await goingNow(ctx);
			if (goal === undefined) return;
			if (stopped) return void (await put({ ...goal, over: "stopped" }, ctx));
			if (failed !== null)
				return void (await put({ ...goal, over: "failed", why: messages.message("words", failed) }, ctx));
			if (await works(ctx)) return;
			if ((await keeper.standing({}, ctx)) === "passed") return void (await put({ ...goal, over: "reached" }, ctx));
			const { state, results } = await keeper.run({}, ctx);
			// Stopped, or another goal, while they ran.
			const now = await goingNow(ctx);
			if (now === undefined) return;
			if (state === "passed") return void (await put({ ...now, over: "reached" }, ctx));
			if (state === "stopped") return void (await put({ ...now, over: "stopped" }, ctx));
			if (state === "none") throw refused(messages.message("noCommands"));
			// Someone spoke to it meanwhile: the end of that turn is checked.
			if (await works(ctx)) return;
			const next = afterFailure(now, state === "stale" ? "stale" : failureOf(results));
			await put(next, ctx);
			if (next.over === "")
				await say(next, "again", state === "stale" ? kept(next) : failedAgain(next, results), ctx);
		};

		return {
			aim: ({ text, rounds, by }, ctx) =>
				inTurn(async () => {
					if ((await goingNow(ctx)) !== undefined) throw refused(messages.message("going"));
					const { items } = await store.projects.all.page({}, 500, ctx);
					// What follows the files says where the session works.
					if ((await keeper.standing({}, ctx)) === "none") throw refused(messages.message("noCommands"));
					const commands = projectOf(items, keeper.live.value)?.commands ?? [];
					const goal: Goal = { text, rounds, round: 1, over: "", why: null, failures: [], by };
					await put(goal, ctx);
					try {
						await say(goal, "aim", aimed(goal, commands), ctx);
					} catch (error) {
						await put({ ...goal, over: "failed", why: saidOf(error) }, ctx);
						throw error;
					}
					return null;
				}),
			// Not in turn: it cuts short what runs.
			stop: async (_args, ctx) => {
				const goal = await goingNow(ctx);
				if (goal !== undefined) await put({ ...goal, over: "stopped" }, ctx);
				await keeper.stop({}, ctx);
				return null;
			},
			ended: (how, ctx) =>
				inTurn(async () => {
					try {
						await ended(how, ctx);
					} catch (error) {
						const goal = await goingNow(ctx);
						if (goal !== undefined) await put({ ...goal, over: "failed", why: saidOf(error) }, ctx);
					}
					return null;
				}),
		};
	});
	contribute(host, checksPlugin.id("going-on"), (self) => {
		const store = self.get(ChecksStore, {});
		const runtime = self.registry(ServerRuntime);
		// What a stop of the server cut off goes on: its turn may have ended meanwhile, or its checks been under way.
		self.open(
			async (context) => {
				const { items } = await store.sessions.going.page({}, 200, context);
				for (const { session } of items) turnEnded(runtime.value, session);
				// Folders whose commands were taken away before that left nothing.
				const { items: projects } = await store.projects.all.page({}, 500, context);
				for (const one of projects)
					if (isIdle(one, projects)) {
						const { machine, repository, below } = one;
						await store.dropProject({ machine, repository, below }, context);
					}
			},
			() => {},
		);
		self.contribute(SessionRemoved, async (session, ctx) => {
			await store.drop({ session }, ctx);
		});
	});
}
