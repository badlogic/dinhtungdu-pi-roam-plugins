// How long a worktree takes, on a real repository: `node … test/bench.ts <repository>`. Not a test; it leaves nothing.

import { NodeExecutionEnv } from "@earendil-works/pi-durable/env/node";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Repositories } from "../git.ts";
import { homeOf } from "../layout.ts";

const at = process.argv[2] ?? process.cwd();
const git = new Repositories(new NodeExecutionEnv({ cwd: at }));
const repo = await git.find(at, context);
if (repo === undefined) throw new Error(`${at} is in no repository`);
const timed = async (what: string, run: () => Promise<unknown>) => {
	const start = performance.now();
	await run();
	console.log(what.padEnd(34), `${Math.round(performance.now() - start)} ms`);
};
const path = (name: string) => `${homeOf(repo.root)}/${name}`;
await timed("without a spare", () => git.make(repo.root, path("bench-a"), "pi/bench-a", context));
await timed("preparing the spare", () => git.prepare(repo.root, context));
await timed("preparing again, nothing changed", () => git.prepare(repo.root, context));
await timed("with the spare", () => git.make(repo.root, path("bench-b"), "pi/bench-b", context));
await timed("removing both", async () => {
	for (const name of ["bench-a", "bench-b"]) await git.remove(repo.root, path(name), `pi/${name}`, context);
});
await timed("deleting them, in the background", () => git.empty(repo.root, context));
