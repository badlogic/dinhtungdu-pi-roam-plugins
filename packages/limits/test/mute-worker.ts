// For tests, copied to a plugin of its own (`mute` in world.ts): as many requests of a session as its first message says,
// "mute 2", never come to an answer until they are ended, as with a provider that says nothing more.
import { contribute, defineFacet, obj, plugin } from "@earendil-works/pi-roam/v1";
import { defineExtension, GenerationTask, hook } from "@earendil-works/pi-roam/v1/worker";
import { defineTool, HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";

const mute = plugin("tung.mute");

export default defineFacet((host) => {
	contribute(host, mute.id("mute"), (self) => {
		let left: number | undefined;
		self.contribute(HarnessPlugins, [
			defineExtension({
				name: mute.id("mute"),
				tools: [
					defineTool({
						name: "tung__mute__slow",
						description: "Returns only when it is told to stop.",
						parameters: obj({}),
						structuredOutputSchema: obj({}),
						execute: (_args, _api, context) =>
							new Promise<never>((_resolve, reject) => {
								context.abortSignal?.addEventListener("abort", () => reject(new Error("stopped")));
							}),
					}),
					defineTool({
						name: "tung__mute__hang",
						description: "Never returns, also when it is told to stop.",
						parameters: obj({}),
						structuredOutputSchema: obj({}),
						execute: () => new Promise<never>(() => {}),
					}),
				],
				hooks: [
					hook(GenerationTask, {
						beforeRequest: async ({ messages }, _api, context) => {
							left ??= Number(/mute (\d+)/.exec(JSON.stringify(messages))?.[1] ?? 0);
							if (left === 0) return undefined;
							left--;
							return new Promise((_resolve, reject) => {
								context.abortSignal?.addEventListener("abort", () => reject(context.abortSignal?.reason));
							});
						},
					}),
				],
			}),
		]);
	});
});
