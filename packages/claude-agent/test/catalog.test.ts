// The list of models: what came with Pi, and over it a newer one from where Pi has its own, also after a restart.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { it } from "node:test";
import { type Ctx, BACKGROUND_CONTEXT as context, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { owner, testServer } from "@earendil-works/pi-roam/v1/testing";
import { Offered } from "../catalog.ts";
import { ROOT } from "./pi.ts";

const cost = { input: 1, output: 2, cacheRead: 0.1, cacheWrite: 1 };
const model = (id: string) => ({
	...{ id, name: id, api: "anthropic-messages", provider: "anthropic", baseUrl: "https://api.anthropic.com" },
	...{ reasoning: true, input: ["text"], contextWindow: 1_000_000, maxTokens: 1000, cost },
});

it("offers a model that came out after this Pi", { timeout: 45_000 }, async () => {
	const paths: string[] = [];
	const server = createServer((request, response) => {
		paths.push(request.url ?? "");
		response.writeHead(200, { "last-modified": new Date(Date.now() + 1e9).toUTCString() });
		response.end(JSON.stringify([model("claude-opus-9"), model("claude-opus-9-20270101"), { id: "broken" }]));
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const modelCatalogOrigin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	const pi = await testServer({ plugins: [ROOT], modelCatalogOrigin }, context);
	try {
		await owner(pi, context);
		const found = await pi.host.root(async (ctx: Ctx<PiRoamPrincipal>) => {
			const offered = await ctx.get(Offered, {});
			await offered.refresh({}, ctx);
			const names = ["claude-opus-9", "claude-opus-9-20270101", "broken", "claude-haiku-4-5"];
			const all = names.map((name) => offered.definition({ model: name as never }, ctx));
			return (await Promise.all(all)).map((one) => (one as { api?: string } | null)?.api);
		}, context);
		assert.deepEqual(found, ["claude-agent-sdk", undefined, undefined, "claude-agent-sdk"]);
		assert.ok(paths.every((path) => path.startsWith("/api/models/providers/anthropic?")));
	} finally {
		await pi.close(context);
		server.close();
	}
});
