// The proof on a session's worker: the agent's tools, and the word that a turn of the main conversation ended.
import {
	arr,
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	contribute,
	defineFacet,
	int,
	obj,
	oneOf,
	opt,
	type Reference,
	reportError,
	str,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { defineExtension, GenerationTask, hook, WorkerBusy, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { MachineUploads } from "@earendil-works/pi-roam/v1/worker/environments";
import { answered, defineTool, HarnessPlugins, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { AgentChecks, Commands, Outcome, PointBrief, PointStanding, Points } from "./contract.ts";
import { GivenSteps, gathered } from "./evidence.worker.ts";
import { checksPlugin } from "./plugin.ts";
import { filesOf, SHELF } from "./points.ts";
import { untake } from "./shots.ts";
import { POINTS, PROPOSE, PROVE, RUN } from "./tools.ts";

const PROVES =
	"These are for you to prove, on the files as they are now: change none. Go each one's way in the running app as a person does, never against production or a person's own data, and put down each with `tung__checks__prove`.";

export default defineFacet((host) => {
	contribute(host, checksPlugin.id("agent"), (self) => {
		const settings = self.registry(SessionSettings);
		const runtime = self.registry(WorkerRuntime);
		const uploads = self.registry(MachineUploads);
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
					defineTool({
						name: POINTS,
						description:
							"What should be true when this session's work is done, and whether it was seen in the running app. With `points`, says them: before you change something people use, one to five plain sentences a person could check (\"Someone can pay with Apple Pay from the cart\"), the whole list each time; the person sees them. You never prove your own: another session does, and one that failed stays until it is true. Without `points`, reads them; a session asked to prove another's work gets those here, and does so before anything else.",
						parameters: obj({ points: opt(Points) }),
						structuredOutputSchema: obj({ points: arr(PointBrief), next: str() }),
						execute: async ({ points }, _api, context) => {
							if (points !== undefined) {
								const said = await checks((held, ctx) => held.say({ points }, ctx), context);
								return answered({ points: said.points, next: said.refused || "They are said. Do the work." });
							}
							const read = await checks((held, ctx) => held.points({}, ctx), context);
							return answered({ points: read.points, next: read.refused || (read.proves ? PROVES : "") });
						},
					}),
					defineTool({
						name: PROVE,
						description:
							"Only for a session asked to prove another's work: puts down how one point went when you used the running app as a person does. `steps`: the whole way there, each with what you `did` (a press, what was typed, a command), what you `saw`, whether it `held` (was as it should be), and files to look at: `picture` (png, jpg), `film` (at most 20 seconds, with a still of it as `picture`), `read` (a text file with what a program printed or what you read underneath: a row, a message, an answer). Pi works out from them whether it is proven. For a mended fault, `before` on every step: the same step on the files of the commit `before`. `unchecked`: why it can't be tried safely or here; it then counts as not checked. No passwords or keys in any of it.",
						parameters: obj({
							point: int(),
							steps: opt(GivenSteps),
							before: opt(str({ min: 1, max: 200 })),
							unchecked: opt(str({ min: 1, max: 1_000 })),
						}),
						structuredOutputSchema: obj({ kept: bool(), standing: PointStanding, next: str() }),
						execute: async ({ point, steps: given = [], before = "", unchecked = "" }, { env }, context) => {
							const no = (next: string) => answered({ kept: false, standing: "untried" as const, next });
							const { refused, place } = await checks((held, ctx) => held.shelf({}, ctx), context);
							if (refused !== "") return no(refused);
							if (env === undefined) return no("You work on no machine with files.");
							const folder = await env.joinPath(
								[await uploads.value.folder(env, context), place, SHELF],
								context,
							);
							if (!folder.ok) return no(folder.error.message);
							const on = { env, images: runtime.value.images, folder: folder.value };
							const { steps, wrong } = await gathered(given, on, context);
							const drop = () => untake(filesOf(steps), env, context);
							if (wrong.length > 0) {
								await drop();
								return no(`Nothing is kept. ${wrong.join("; ")}`);
							}
							const put = { point, steps, before, why: unchecked };
							const done = await checks((held, ctx) => held.prove(put, ctx), context);
							if (done.refused === "") return answered({ kept: true, standing: done.standing, next: "" });
							await drop();
							return no(`Nothing is kept. ${done.refused}`);
						},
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
