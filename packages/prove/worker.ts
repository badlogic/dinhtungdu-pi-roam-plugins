// When an agent that changed something a person can use says that it is done, one prompt has it tried by a fresh agent
// first. By Pi's hooks around a turn on the session's worker; nothing is kept, and what is known goes with the worker.
import { type Context, contribute, defineFacet, reportError } from "@earendil-works/pi-roam/v1";
import { conversationId, conversationKey, inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import {
	defineExtension,
	GenerationTask,
	type HookApi,
	hook,
	LiveDoc,
	ToolTask,
} from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { changedIn, type Files, filesIn, mayBeSeen } from "./change.ts";
import { provePlugin } from "./plugin.ts";
import PROMPT from "./prompt.txt";
import { FINISH, SPAWN } from "./tools.ts";

/** The tools a file can be changed with. */
const CHANGES = new Set(["bash", "write", "edit"]);
/** How often it is asked for until somebody writes again. */
const MOST = 3;
const PAGE = 200;

/** Said where a piece of a project's work calls itself done. */
const FINISH_AFTER = `\n\nNothing of your \`finish\` was done. Do this first and commit what you mended, then call it again; its note is your answer.`;

export default defineFacet((host) => {
	contribute(host, provePlugin.id("agent"), (self) => {
		const harness = self.registry(SessionHarness);
		const settings = self.registry(SessionSettings);
		/** How the files were before the work that wasn't tried yet, by its folder. */
		const before = new Map<string, Promise<Files | undefined>>();
		/** The files that were asked about, or given to a fresh agent after that. */
		let tried = "";
		let asked = 0;
		let heard: number | undefined;

		const isMain = (id: HookApi["conversationId"]) =>
			settings.value?.known === true && settings.value.main === conversationKey(id);
		const envOf = async (id: HookApi["conversationId"], context: Context) => {
			const at = await harness.value?.location(conversationKey(id), context);
			return at === undefined ? undefined : harness.value?.env(at, context);
		};
		/** Whether an agent the main one sent off is at work: its turn isn't the last word then. */
		const othersWork = async (context: Context) => {
			const [open, now] = [harness.value, settings.value];
			if (open === undefined || now?.known !== true) return false;
			for (const key of now.conversations.keys())
				if (key !== now.main && (await open.durable.snapshot(LiveDoc, conversationId(key), context))?.run)
					return true;
			return false;
		};
		/** The last input that is neither ours nor an agent's of this session. */
		const lastHeard = async (api: HookApi, context: Context) => {
			let cursor: Parameters<HookApi["entries"]>[2];
			do {
				const page = await api.entries({ order: "descending" }, PAGE, cursor, context);
				for (const entry of page.items) {
					const author = inputAuthor(entry);
					const own = author?.kind === "plugin" && author.plugin === provePlugin.name;
					if (author !== undefined && !own && author.kind !== "subagent" && author.kind !== "conversation")
						return entry.id;
				}
				cursor = page.next;
			} while (cursor !== undefined);
			return undefined;
		};
		/** Whether what was changed has to be tried now. */
		const isDue = async (api: HookApi, context: Context): Promise<boolean> => {
			const env = await envOf(api.conversationId, context);
			const was = env === undefined ? undefined : await before.get(env.cwd);
			if (env === undefined || was === undefined) return false;
			const now = await filesIn(env, context);
			if (now === undefined) return false;
			const last = await lastHeard(api, context);
			if (last !== heard) [heard, asked] = [last, 0];
			if (now.tree !== tried && asked < MOST && mayBeSeen(await changedIn(env, was, now, context))) {
				tried = now.tree;
				asked += 1;
				return true;
			}
			before.clear();
			return false;
		};

		self.contribute(HarnessPlugins, [
			defineExtension({
				name: provePlugin.id("agent"),
				hooks: [
					hook(ToolTask, {
						beforeTool: async ({ name }, api, context) => {
							try {
								if (CHANGES.has(name)) {
									const env = await envOf(api.conversationId, context);
									if (env === undefined) return undefined;
									if (!before.has(env.cwd))
										before.set(
											env.cwd,
											filesIn(env, context).catch(() => undefined),
										);
									await before.get(env.cwd);
								} else if (name === SPAWN && asked > 0) {
									const env = await envOf(api.conversationId, context);
									tried = (env && (await filesIn(env, context))?.tree) ?? tried;
								} else if (name === FINISH && (await isDue(api, context)))
									return { block: PROMPT + FINISH_AFTER };
							} catch (error) {
								reportError("prove: before a tool", error);
							}
							return undefined;
						},
					}),
					hook(GenerationTask, {
						onYield: async (_answer, api, context) => {
							try {
								if (before.size === 0 || !isMain(api.conversationId) || (await othersWork(context)))
									return undefined;
								if (await isDue(api, context))
									await harness.value?.submit(
										settings.value?.known === true ? settings.value.main : undefined,
										{
											text: PROMPT,
											requestId: `prove:${api.taskId}`,
											author: { kind: "plugin", plugin: provePlugin.name, name: "Prove" },
											whenBusy: "followUp",
										},
										context,
									);
							} catch (error) {
								reportError("prove: at a turn's end", error);
							}
							return undefined;
						},
					}),
				],
			}),
		]);
	});
});
