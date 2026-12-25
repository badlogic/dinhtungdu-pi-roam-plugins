// The provider on the server: how the Claude Code on this machine stands, its models, who may use it, and where it is
// for each request. There is no sign-in here to give: a request is told only which program to run.
import { tmpdir } from "node:os";
import {
	BACKGROUND_CONTEXT,
	constant,
	defineFacet,
	forbidden,
	invalid,
	type JsonValue,
	method,
	obj,
	opt,
	type PiRoamPrincipal,
	reportError,
	str,
	untilAborted,
} from "@earendil-works/pi-roam/v1";
import {
	DEFAULT_PROMPT_CACHE,
	type ModelProviderInfo,
	type ModelsRefreshedAt,
	PromptCache,
	type ProviderTypeId,
} from "@earendil-works/pi-roam/v1/providers";
import { admitOwner, NodeExecutionEnv, ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { ModelDefinitions, ModelRows, modelRows, setPromptCache } from "@earendil-works/pi-roam/v1/server/providers";
import { Finder } from "./claude-code.ts";
import { ClaudeCode, ClaudeHere, ClaudeProvider } from "./contract.ts";
import { messages } from "./messages.ts";
import { models } from "./models.ts";
import { claudePlugin } from "./plugin.ts";
import { PROGRAM } from "./program.ts";
import { isOwner, ownersAlone } from "./whose.ts";

/** Somebody looks at it and runs the command beside it: this is how soon the page follows. */
const SOON = 3000;
/** Signed in, it seldom changes. */
const LATER = 60_000;

/** How Claude Code stands, looked at while anyone holds it. */
const Looked = claudePlugin.local("looked", {
	version: 1,
	params: {},
	members: { claude: ClaudeCode, look: method(obj({}), obj({ claude: ClaudeCode, program: opt(str()) })) },
});
const Rows = claudePlugin.local("model-rows", { version: 1, params: {}, members: { rows: ModelRows } });
const PromptCacheValue = claudePlugin.thingValue(ClaudeProvider, "prompt-cache", {
	version: 1,
	schema: PromptCache,
	empty: DEFAULT_PROMPT_CACHE,
});

/** The name of its maker, as Pi's own provider of Claude has it: what tells the two apart is the thing's own name. */
const NAME = "Claude Agent SDK";
const TYPE = claudePlugin.id("claude") as string as ProviderTypeId;

export default defineFacet((host, self) => {
	const finder = new Finder(new NodeExecutionEnv({ cwd: tmpdir() }));
	host.serve(Looked, (_params, object) => {
		const claude = object.writable<ClaudeCode>({ kind: "missing" });
		const look = async () => {
			const found = await finder.look();
			if (JSON.stringify(found.claude) !== JSON.stringify(claude.value)) claude.set(found.claude);
			return found;
		};
		object.open(
			async () => void (await look()),
			() => {},
		);
		object.onLive(async (ctx) => {
			const ended = untilAborted(ctx).then(
				() => true,
				() => true,
			);
			const rest = (ms: number) => new Promise<false>((resolve) => setTimeout(() => resolve(false), ms).unref());
			while (!(await Promise.race([ended, rest(claude.value.kind === "signedIn" ? LATER : SOON)])))
				await look().catch((error: unknown) => reportError("claude-agent: looking at Claude Code", error));
		});
		return { claude: object.derive([claude], ([now]) => now), look: async () => look() };
	});
	host.serve(
		ClaudeHere,
		(_params, _principal, _admitted, object) => {
			const looked = object.get(Looked, {});
			return { claude: object.derive([looked.claude], ([claude]) => claude) };
		},
		{ admit: admitOwner },
	);
	host.serve(Rows, (_params, object) => {
		const infos = object.writable<Awaited<ReturnType<typeof models>>["infos"]>([]);
		object.open(
			async () => infos.set((await models()).infos),
			() => {},
		);
		return {
			rows: modelRows(
				object,
				object.derive([infos], ([now]) => now),
			),
		};
	});
	thingServer(host, ClaudeProvider, {
		policy: { restrict: {} },
		values: [PromptCacheValue],
		implement: ({ thing, self: object }) => {
			const looked = object.get(Looked, {});
			const runtime = object.registry(ServerRuntime);
			const promptCache = PromptCacheValue.at(object, thing);
			return {
				claude: object.derive([looked.claude], ([claude]) => claude),
				info: object.derive(
					[looked.claude],
					([claude]): ModelProviderInfo => ({
						...{ providerType: TYPE, providerName: NAME, catalog: { kind: "listed" } },
						method: claude.kind === "signedIn" && claude.by === "use" ? "api_key" : "oauth",
						status: claude.kind === "signedIn" ? "signedIn" : "signInAgain",
					}),
				),
				models: object.list("models", object.get(Rows, {}).rows).value,
				authorize: async (_args, ctx) => {
					const asker = ctx.principal as PiRoamPrincipal | undefined;
					if (asker?.kind === "worker") {
						const alone = await runtime.value.host.root(
							(server) => ownersAlone(asker.session, server),
							BACKGROUND_CONTEXT,
						);
						if (!alone)
							throw forbidden("claude-agent: others write in this session", {
								message: messages.message("othersHere"),
							});
					}
					const { claude, program } = await looked.look({}, ctx);
					if (claude.kind !== "signedIn" || program === undefined)
						throw invalid("args", "claude-agent: Claude Code isn't signed in", {
							message: messages.message(claude.kind === "missing" ? "missing" : "signInThere"),
						});
					return { auth: {}, env: { [PROGRAM]: program }, source: "Claude Code" };
				},
				signInAgain: async () => {
					throw invalid("args", "claude-agent: Claude Code signs in by itself", {
						message: messages.message("signInThere"),
					});
				},
				modelsRefreshedAt: constant<ModelsRefreshedAt>({ kind: "none" }),
				refreshModels: async () => {
					throw invalid("args", "claude-agent: no live catalog", { message: messages.message("noList") });
				},
				promptCache: promptCache.value,
				setPromptCache: (change, ctx) => setPromptCache(promptCache, change, ctx),
			};
		},
		making: async ({ by }, ctx) => {
			if (by.kind !== "person" || by.person === undefined || !(await isOwner(by.person, ctx)))
				throw forbidden("claude-agent: only an owner makes it", { message: messages.message("ownersOnly") });
		},
	});
	self.contribute(ModelDefinitions, [
		{
			kind: ClaudeProvider.name,
			definition: async (_thing, model): Promise<JsonValue | undefined> => (await models()).definitions.get(model),
		},
	]);
});
