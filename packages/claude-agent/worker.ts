// The provider on a session's worker: its requests go to Claude Codes this process starts and ends. Anthropic's SDK is
// loaded at the first of them, from the plugin's own dependencies: a session that uses another model pays nothing.
import { createRequire } from "node:module";
import type { query } from "@anthropic-ai/claude-agent-sdk";
import { pluginFile } from "@earendil-works/chord/plugins";
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import { ClaudeProvider } from "./contract.ts";
import { claudePlugin } from "./plugin.ts";
import { Requests } from "./requests.ts";

const sdk = (): typeof query => createRequire(pluginFile("plugin.json"))("@anthropic-ai/claude-agent-sdk").query;

export default defineFacet((host, self) => {
	thingHarness(self, ClaudeProvider);
	contribute(host, claudePlugin.id("requests"), (part) => {
		const requests = part.open(
			async () => new Requests(sdk),
			(opened) => opened.close(),
		);
		part.contribute(ModelProviderCode, [
			{ kind: ClaudeProvider.name, load: async () => requests.value.provider("claude", "Claude Agent SDK") },
		]);
	});
});
