// The project's tasks on the server: the list as people and agents see it, and what a task's own session says.
import {
	allow,
	type Ctx,
	constant,
	defineFacet,
	deny,
	invalid,
	type PiRoamPrincipal,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { TasksKind, Work } from "./contract.ts";
import { Crew, goOn, serveCrew } from "./crew.ts";
import { messages } from "./messages.ts";
import { added, changed, moved, RuleError, without } from "./rules.ts";
import { serveStore, WorkStore } from "./store.ts";
import { type Stored, TasksValue } from "./stored.ts";

export default defineFacet((host) => {
	serveStore(host);
	serveCrew(host);
	thingServer(host, TasksKind, {
		values: [TasksValue],
		implement: ({ thing, workspace, self }) => {
			const stored = TasksValue.at(self, thing);
			const crew = self.get(Crew, { list: thing });
			const runtime = self.registry(ServerRuntime);
			const change = async (fn: (now: Stored) => Stored, ctx: Ctx<PiRoamPrincipal>): Promise<null> => {
				let refusal: string | undefined;
				await stored.update((now) => {
					refusal = undefined;
					try {
						return fn(now);
					} catch (error) {
						if (!(error instanceof RuleError)) throw error;
						refusal = error.message;
						return now;
					}
				}, ctx);
				if (refusal !== undefined)
					throw invalid("args", `project: ${refusal}`, { message: messages.message("rule", refusal) });
				return null;
			};
			/** What the change lets begin, begun behind the answer. */
			const go = () => goOn(runtime.value, thing, workspace);
			return {
				tasks: () => self.derive([stored.value], ([now]) => now.tasks),
				settings: () => self.derive([stored.value], ([now]) => now.settings),
				add: async ({ tasks }, ctx) => {
					let ids: number[] = [];
					// The session that plans hears how it goes.
					const lead = ctx.principal?.kind === "worker" ? ctx.principal.session : undefined;
					await change((now) => {
						const next = added(now.tasks, tasks, Date.now());
						ids = next.ids;
						return { ...now, tasks: next.tasks, lead: lead ?? now.lead };
					}, ctx);
					go();
					return ids;
				},
				change: ({ task, ...given }, ctx) =>
					change((now) => ({ ...now, tasks: changed(now.tasks, task, given) }), ctx),
				remove: async ({ task }, ctx) => {
					await change((now) => ({ ...now, tasks: without(now.tasks, task) }), ctx);
					go();
					return null;
				},
				set: async (given, ctx) => {
					await change((now) => ({ ...now, settings: { ...now.settings, ...given } }), ctx);
					go();
					return null;
				},
				answer: ({ task, text }, ctx) => crew.answer({ workspace, task, text }, ctx),
				land: async ({ task }, ctx) => ({
					landed: (await crew.land({ workspace, task }, ctx)).kind !== "conflict",
				}),
				done: async ({ task }, ctx) => {
					await change((now) => ({ ...now, tasks: moved(now.tasks, task, "done", "", Date.now()) }), ctx);
					go();
					return null;
				},
				again: async ({ task }, ctx) => {
					await change(
						(now) => ({
							...now,
							tasks: changed(now.tasks, task, { state: "waiting", session: null, note: "", at: Date.now() }),
						}),
						ctx,
					);
					go();
					return null;
				},
				plan: ({ wish }, ctx) => crew.plan({ workspace, wish }, ctx),
			};
		},
	});
	host.serve(
		Work,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(WorkStore, {});
			const at = async (ctx: Ctx<PiRoamPrincipal>) => {
				const row = (await store.rows.one.page({ session }, 1, ctx)).items[0];
				if (row === undefined) return undefined;
				const { list, workspace, task } = row;
				return { crew: await ctx.get(Crew, { list }), at: { workspace, task, session } };
			};
			const must = async (ctx: Ctx<PiRoamPrincipal>) => {
				const found = await at(ctx);
				if (found === undefined) throw invalid("args", "project: this session does no task of a list");
				return found;
			};
			return {
				finish: async ({ note }, ctx) => {
					const { crew, at } = await must(ctx);
					return crew.finish({ ...at, note }, ctx);
				},
				need: async ({ question }, ctx) => {
					const { crew, at } = await must(ctx);
					return crew.need({ ...at, question }, ctx);
				},
				resumed: async (_args, ctx) => {
					const found = await at(ctx);
					if (found !== undefined)
						await found.crew.resumed({ task: found.at.task, session: found.at.session }, ctx);
					return null;
				},
				ended: async ({ run, failed }, ctx) => {
					const found = await at(ctx);
					if (found !== undefined) await found.crew.ended({ ...found.at, run, failed }, ctx);
					return null;
				},
			};
		},
		{ admit: ({ session }, principal) => constant(isOwn(session, principal) ? IN : OUT) },
	);
});

/** Only the session's own agents say how their task went. */
const isOwn = (session: SessionId, principal: PiRoamPrincipal) =>
	principal.kind === "worker" && principal.session === session;
const IN = allow({});
const OUT = deny("project: only the session itself");
