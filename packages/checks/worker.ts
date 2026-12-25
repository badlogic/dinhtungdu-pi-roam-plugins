// The checks on a session's worker: the agent's two tools, and the word that a turn of the main conversation ended.
import {
	BACKGROUND_CONTEXT,
	type Context,
	contribute,
	defineFacet,
	obj,
	oneOf,
	type Reference,
	reportError,
	str,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { defineExtension, GenerationTask, hook, WorkerBusy, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, HarnessPlugins, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { AgentChecks, Commands, Outcome } from "./contract.ts";
import { checksPlugin } from "./plugin.ts";
import { PROPOSE, RUN } from "./tools.ts";

export default defineFacet((host) => {
	contribute(host, checksPlugin.id("agent"), (self) => {
		const settings = self.registry(SessionSettings);
		const runtime = self.registry(WorkerRuntime);
		const busy = self.writable(0);
		self.contribute(WorkerBusy, busy);
		const checks = <T>(
			does: (checks: Reference<typeof AgentChecks>, ctx: Context) => Promise<T>,
			context: Context,
		) => {
			const { session, host: worker } = runtime.value;
			return worker.root(async (ctx) => does(await ctx.get(AgentChecks, { session }), ctx), context);
		};
		self.contribute(HarnessPlugins, [
			defineExtension({
				name: checksPlugin.id("agent"),
				tools: [
					defineTool({
						name: PROPOSE,
						description:
							"Proposes the commands Pi itself is to run as this project's checks, such as `npm run check` and `npm test`, for every session in this folder: the whole list, in order, in place of those in force. Look at the project first: only commands that exist, end by themselves and change no files. The person sees them with a button and decides; nothing changes before that. `same`: they are in force already.",
						parameters: obj({ commands: Commands }),
						structuredOutputSchema: obj({ kind: oneOf("proposed", "same"), next: str() }),
						execute: async (given, _api, context) => {
							const { kind } = await checks((held, ctx) => held.propose(given, ctx), context);
							const next =
								kind === "same" ? "Nothing to decide." : "The person decides with a button. Don't wait for it.";
							return answered({ kind, next });
						},
					}),
					defineTool({
						name: RUN,
						description:
							"Has Pi run the project's checks on the files as they are now, and answers each command's exit code and the end of its output. The person sees the result as Pi's own, until a file changes: run it once the work is done. `none`: the project names no commands yet. `stale`: files changed while they ran.",
						parameters: obj({}),
						structuredOutputSchema: Outcome,
						execute: async (_args, _api, context) =>
							answered(await checks((held, ctx) => held.run({}, ctx), context)),
					}),
				],
				hooks: [
					hook(GenerationTask, {
						onRunEnd: (end, api) => {
							const now = settings.value;
							if (now?.known !== true || now.ended || now.main !== conversationKey(api.conversationId)) return;
							if (end.kind === "unanswered" && end.reason === "nothing_to_answer") return;
							const stopped =
								(end.kind === "unanswered" && end.reason === "aborted") ||
								(end.kind === "answered" && end.cut === "aborted");
							const failed =
								end.kind === "answered" || stopped ? null : (end.detail ?? end.reason).slice(0, 2_000);
							busy.set(busy.value + 1);
							void checks((held, ctx) => held.ended({ failed, stopped }, ctx), BACKGROUND_CONTEXT)
								.catch((error: unknown) => reportError("checks: saying a turn ended", error))
								.finally(() => busy.set(busy.value - 1));
						},
					}),
				],
			}),
		]);
	});
});
