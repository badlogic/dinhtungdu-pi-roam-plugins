// Has every project look at its finished work now and then, with no page open and after a restart too (`crew.ts`, `tidy`).
import { contribute, type FacetHost, type PiRoamPrincipal, reportError } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { Crew } from "./crew.ts";
import { tasksPlugin } from "./plugin.ts";
import { WorkStore } from "./store.ts";

const EVERY = 60_000;
/** Soon after a start, so that a session put in the Archive by hand right after it is known (`stored.ts`, `Known`). */
const FIRST = 3_000;

export function serveTidy(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, tasksPlugin.id("tidy"), (self) => {
		const store = self.get(WorkStore, {});
		const runtime = self.registry(ServerRuntime);
		self.open(
			async (context) => {
				let busy = false;
				const pass = async () => {
					if (busy) return;
					busy = true;
					try {
						await runtime.value.host.root(async (ctx) => {
							for (const { list, workspace } of (await store.rows.conversations.page({}, 500, ctx)).items)
								await (await ctx.get(Crew, { list }))
									.tidy({ workspace, now: Date.now() }, ctx)
									.catch((error: unknown) => reportError("tasks: putting finished sessions away", error));
						}, context);
					} catch (error) {
						if (!context.abortSignal?.aborted) reportError("tasks: looking for finished sessions", error);
					} finally {
						busy = false;
					}
				};
				const first = setTimeout(() => void pass(), FIRST);
				const timer = setInterval(() => void pass(), EVERY);
				return { first, timer };
			},
			({ first, timer }) => {
				clearTimeout(first);
				clearInterval(timer);
			},
		);
	});
}
