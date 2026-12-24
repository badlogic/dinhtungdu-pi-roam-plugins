// The model that writes the titles: the cheapest of the session's own provider, so the conversation goes to no
// company its people didn't choose for it. The harness's `Models` offers only the models a session's settings name, so
// this one gets a `Models` of its own: the definition the server gives the session's worker, the provider kind's request
// code, and each request authorized by the provider's thing as the session's agents (Use). The same as in
// `tung.replies`, copied so that each plugin works without the other.
import {
	type Api,
	type Context,
	type KindName,
	type Model,
	PluginError,
	type SessionId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type ModelInfo, type ModelProvider, SessionModels } from "@earendil-works/pi-roam/v1/providers";
import { createModels, type Models, type WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import type { InterfaceHeld } from "@earendil-works/pi-roam/v1/worker/harness";
import type { ModelProviderRequests } from "@earendil-works/pi-roam/v1/worker/providers";

/** A model and what calls it. */
export type Callable = { readonly models: Models; readonly model: Model<Api> };

/** A smaller context could not hold what is quoted. */
const CONTEXT_MIN = 32_000;

/** What a request costs, about: some 2,000 tokens in and 10 out. */
const price = ({ cost }: Pick<ModelInfo, "cost">): number => cost.input * 200 + cost.output;

/**
 * The cheapest of `offered` that costs less than model `own`; none when nothing does. A price of 0 says nothing (an
 * unknown price, a free tier with limits and terms of its own), so such a model is never picked.
 */
export function cheapest(offered: readonly ModelInfo[], own: string): ModelInfo | undefined {
	const limit = offered.find(({ model }) => model === own);
	if (limit === undefined) return undefined;
	return offered
		.filter((info) => price(info) > 0 && price(info) < price(limit) && info.contextWindow >= CONTEXT_MIN)
		.sort((a, b) => price(a) - price(b))[0];
}

/** What finding the cheap model reads. */
export type Source = {
	readonly session: SessionId;
	readonly host: WorkerRuntime["host"];
	/** The model providers the session's agents hold. */
	readonly held: readonly InterfaceHeld<typeof ModelProvider>[];
	/** The request code of a model provider kind. */
	readonly code: (kind: KindName) => ModelProviderRequests | undefined;
};

/** The cheap model beside model `own` of `provider`; `undefined` when none is cheaper or it can't be called here. */
export async function cheapModel(
	{ session, host, held, code }: Source,
	provider: string,
	own: string,
	context: Context,
): Promise<Callable | undefined> {
	const thing = held.find((one) => one.thing === provider);
	const authorize = thing && withTicks(thing.ref, "use")?.authorize;
	const requests = thing && code(thing.kind);
	if (thing === undefined || authorize === undefined || requests === undefined) return undefined;
	const definition = await host.root(async (ctx) => {
		const offered = withTicks(await ctx.get(SessionModels, { workspace: session, agents: "own" }), "worker");
		const rows = await offered?.list({}, ctx);
		const cheap = cheapest(rows?.find((row) => row.provider === thing.thing)?.models ?? [], own);
		if (cheap === undefined) return undefined;
		// pi-ai's definition, sent without a schema.
		return (await offered?.definition({ provider: thing.thing, model: cheap.model }, ctx)) as Model<Api> | undefined;
	}, context);
	if (definition === undefined) return undefined;
	try {
		// A provider with a configuration of its own authorizes only the harness's own requests.
		await authorize({}, context);
	} catch (error) {
		if (error instanceof PluginError) return undefined;
		throw error;
	}
	const requestCode = await requests.load();
	const model = { ...definition, provider };
	const models = createModels();
	models.setProvider({
		id: provider,
		name: requestCode.name,
		auth: { apiKey: { name: requestCode.name, resolve: () => authorize({}, context) } },
		getModels: () => [model],
		// The request code knows its provider by pi-ai's id.
		stream: (sent, request, options) => requestCode.stream({ ...sent, provider: requestCode.id }, request, options),
		streamSimple: (sent, request, options) =>
			requestCode.streamSimple({ ...sent, provider: requestCode.id }, request, options),
	});
	return { models, model };
}
