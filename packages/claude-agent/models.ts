// The models Claude Code answers with: Pi's own list of Claude's, as far as Claude Code runs them on a plan.
import type { Api, JsonValue, Model } from "@earendil-works/pi-roam/v1";
import type { ModelInfo } from "@earendil-works/pi-roam/v1/providers";
import { loadProvider } from "@earendil-works/pi-roam/v1/server";
import { modelDefinition, modelInfo } from "@earendil-works/pi-roam/v1/server/providers";
import { API } from "./program.ts";

/** One release of a model by its date: the name without a date is the same one. */
const DATED = /-\d{8}$/;
/** These reach a million tokens only where a plan has it included or for an extra charge. */
const SHORT = new Set(["claude-opus-4-6", "claude-sonnet-4-6"]);
const SHORT_WINDOW = 200_000;

export type Models = { readonly infos: ModelInfo[]; readonly definitions: ReadonlyMap<string, JsonValue> };

/** `models`, Pi's own of Claude, as this provider offers them. */
export function offered(models: readonly Model<Api>[]): Models {
	const all = models
		.filter(({ id }) => !DATED.test(id))
		.map((model): Model<Api> => {
			// Claude Code keeps its cache by itself: no lifetime to choose, and nothing for Pi to keep warm.
			const { promptCache: _, headers: __, baseUrl: ___, ...rest } = model;
			const contextWindow = SHORT.has(model.id) ? SHORT_WINDOW : model.contextWindow;
			const name = model.name.replace(/ \(latest\)$/, "");
			return { ...rest, name, api: API, provider: "claude", baseUrl: "", contextWindow };
		});
	return { infos: all.map(modelInfo), definitions: new Map(all.map((model) => [model.id, modelDefinition(model)])) };
}

let loaded: Promise<Models> | undefined;

/** The models offered, read once. */
export function models(): Promise<Models> {
	loaded ??= loadProvider("anthropic").then((provider) => offered(provider?.getModels() ?? []));
	return loaded;
}
