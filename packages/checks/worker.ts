// The proof on a session's worker: the agent's tools, and the word that a turn of the main conversation ended.
import {
	arr,
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	contribute,
	defineFacet,
	int,
	invalid,
	obj,
	oneOf,
	opt,
	type Reference,
	reportError,
	str,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	defineExtension,
	type EntryId,
	GenerationTask,
	hook,
	LiveDoc,
	WorkerBusy,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import { MachineUploads } from "@earendil-works/pi-roam/v1/worker/environments";
import { answered, defineTool, HarnessPlugins, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { serveBench } from "./bench.worker.ts";
import { AgentChecks, Commands, Outcome, PointBrief, PointStanding, Points } from "./contract.ts";
import { GivenSteps, gathered } from "./evidence.worker.ts";
import { ORIGINS, Origins } from "./notify.ts";
import { checksPlugin } from "./plugin.ts";
import { filesOf, SHELF } from "./points.ts";
import { untake } from "./shots.ts";
import { POINTS, PROPOSE, PROVE, PROVER, RUN, TOOLS } from "./tools.ts";

const PROVES =
	"These are for you to prove, on the files as they are now: change none. Go each one's way in the running app as a person does, never against production or a person's own data, and put down each with `tung__checks__prove`.";
/** The tools about points stand together in scripts, so that whoever proves can be given these alone. */
const NAMESPACE = {
	name: TOOLS,
	description:
		"Points: what should be true when your work is done, said before you change something people use, and seen in the running app by another agent once you say that it is.",
};
/** How long the first step of a run waits for its beginning to be written down (ms). */
const BEGINS = 5_000;

export default defineFacet((host) => {
	serveBench(host);
	contribute(host, checksPlugin.id("agent"), (self) => {
		const settings = self.registry(SessionSettings);
		const runtime = self.registry(WorkerRuntime);
		const uploads = self.registry(MachineUploads);
		const busy = self.writable(0);
		self.contribute(WorkerBusy, busy);
		self.contribute(Origins, ORIGINS);
		/** The run of the main conversation whose beginning was told. */
		let begun: EntryId | null | undefined;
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
						namespace: NAMESPACE,
						description:
							"What should be true when this session's work is done, and whether it was seen in the running app. With `points`, says them: before you change something people use, one to five plain sentences a person could check (\"Someone can pay with Apple Pay from the cart\"), the whole list each time; the person sees them. You never prove your own: once you say that the work is done another agent does, by itself, and you hear what failed; that point stays until it is true. Without `points`, reads them; whoever is asked to prove another's work gets those here, and does so before anything else.",
						parameters: obj({ points: opt(Points) }),
						structuredOutputSchema: obj({ points: arr(PointBrief), next: str() }),
						execute: async ({ points }, api, context) => {
							const conversation = conversationKey(api.conversationId);
							if (points !== undefined) {
								const said = await checks((held, ctx) => held.say({ conversation, points }, ctx), context);
								return answered({ points: said.points, next: said.refused || "They are said. Do the work." });
							}
							const read = await checks((held, ctx) => held.points({ conversation }, ctx), context);
							return answered({ points: read.points, next: read.refused || (read.proves ? PROVES : "") });
						},
					}),
					defineTool({
						name: PROVE,
						namespace: NAMESPACE,
						description:
							"Only for whoever is asked to prove another's work: puts down how one point went when you used the running app as a person does. `run`: the id of the run it was seen in; `steps`: the way there, each `{ n, saw, held }`: its number in that run, what you saw, whether it was as it should be; `against: true` on those with which you tried to make it fail, at least one where it is proven. What was done, the picture, the film and what was read underneath come from the run's own record. Pi works out from the steps whether it is proven. For a mended fault, `before`: the id of a run on the commit from before (`start` with `at`), and on each step up to the one that failed there `before: { n, saw, held }`. `unchecked`: why it can't be tried safely or here; it then counts as not checked. A session of its own that uses an app in another way gives instead of `run` and `n` what it `did`, and files: `picture` (png, jpg), `film` (at most 20 seconds, with a still), `read` (a text file), and as `before` the commit. No passwords or keys in any of it.",
						parameters: obj({
							point: int(),
							run: opt(str({ min: 1, max: 200 })),
							steps: opt(GivenSteps),
							before: opt(str({ min: 1, max: 200 })),
							unchecked: opt(str({ min: 1, max: 1_000 })),
						}),
						structuredOutputSchema: obj({ kept: bool(), standing: PointStanding }),
						execute: async (
							{ point, run = "", steps: given = [], before = "", unchecked = "" },
							{ env, conversationId },
							context,
						) => {
							const conversation = conversationKey(conversationId);
							// Thrown, so that no script goes on as if it were kept.
							const no = (why: string): never => {
								throw invalid("args", `checks: ${why}`);
							};
							const { refused, place } = await checks((held, ctx) => held.shelf({ conversation }, ctx), context);
							if (refused !== "") return no(refused);
							if (env === undefined) return no("You work on no machine with files.");
							const runs =
								run === ""
									? { refused: "", run: null, before: null }
									: await checks((held, ctx) => held.driven({ conversation, run, before }, ctx), context);
							if (runs.refused !== "") return no(runs.refused);
							const folder = await env.joinPath(
								[await uploads.value.folder(env, context), place, SHELF],
								context,
							);
							if (!folder.ok) return no(folder.error.message);
							const on = { env, images: runtime.value.images, folder: folder.value };
							const { steps, wrong } = await gathered(given, runs, on, context);
							const drop = () => untake(filesOf(steps), env, context);
							if (wrong.length > 0) {
								await drop();
								return no(`Nothing is kept. ${[...new Set(wrong)].join("; ")}`);
							}
							const commit = runs.before?.doctor?.commit ?? before;
							const hard = given.some(({ against }) => against === true);
							const put = { point, steps, before: commit, why: unchecked, run, hard };
							const done = await checks((held, ctx) => held.prove({ conversation, given: put }, ctx), context);
							if (done.refused === "") return answered({ kept: true, standing: done.standing });
							await drop();
							return no(`Nothing is kept. ${done.refused}`);
						},
					}),
				],
				hooks: [
					hook(GenerationTask, {
						// Before a run's first request: how the files stand then is what its work is held against.
						beforeRequest: async (_request, api, context) => {
							const now = settings.value;
							const conversation = conversationKey(api.conversationId);
							if (now?.known !== true || now.ended || now.main !== conversation) return undefined;
							const run = (await api.snapshot(LiveDoc, api.conversationId, context))?.run?.first ?? null;
							if (run === begun) return undefined;
							begun = run;
							const began = checks((held, ctx) => held.began({}, ctx), BACKGROUND_CONTEXT).catch(
								(error: unknown) => reportError("checks: saying a turn began", error),
							);
							await Promise.race([began, new Promise((resolve) => setTimeout(resolve, BEGINS))]);
							return undefined;
						},
						onRunEnd: (end, api) => {
							const now = settings.value;
							if (now?.known !== true || now.ended) return;
							if (end.kind === "unanswered" && end.reason === "nothing_to_answer") return;
							const conversation = conversationKey(api.conversationId);
							const isMain = now.main === conversation;
							// Of the others only the one that proves counts, and the server knows which that is.
							if (!isMain && now.conversations.get(conversation)?.name !== PROVER) return;
							const stopped =
								(end.kind === "unanswered" && end.reason === "aborted") ||
								(end.kind === "answered" && end.cut === "aborted");
							const failed =
								end.kind === "answered" || stopped ? null : (end.detail ?? end.reason).slice(0, 2_000);
							busy.set(busy.value + 1);
							void checks(
								(held, ctx) =>
									isMain
										? held.ended({ failed, stopped }, ctx)
										: held.tried({ conversation, failed, stopped }, ctx),
								BACKGROUND_CONTEXT,
							)
								.catch((error: unknown) => reportError("checks: saying a turn ended", error))
								.finally(() => busy.set(busy.value - 1));
						},
					}),
				],
			}),
		]);
	});
});
