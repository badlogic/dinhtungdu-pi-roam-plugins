// Has every project looked after now and then, with no page open and after a restart too: wake-ups that are due, pieces
// that may begin, sessions that wait or fell silent (`crew.ts`, `tick`), and finished ones on their way to the Archive
// (`tidy`). A moment is due once the clock is past it, so a Mac that slept or a Pi that was off only makes it late.
import { contribute, type FacetHost, type PiRoamPrincipal, reportError } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { Crew } from "./crew.ts";
import { Machines } from "./machine.ts";
import { tasksPlugin } from "./plugin.ts";
import { WorkStore } from "./store.ts";

const EVERY = Number(process.env.TASKS_LOOK_MS ?? 15_000);
const TIDY = 60_000;
/** Soon after a start, so that a session put in the Archive by hand right after it is known (`stored.ts`, `Known`). */
const FIRST = 3_000;

export function serveClock(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, tasksPlugin.id("clock"), (self) => {
		const store = self.get(WorkStore, {});
		const runtime = self.registry(ServerRuntime);
		// Held, so that what it saw in the last minutes stays.
		const machines = self.get(Machines, {});
		self.open(
			async (context) => {
				void machines;
				const busy = new Set<string>();
				let tidied = 0;
				const pass = async () => {
					const now = Date.now();
					const tidies = now - tidied >= TIDY;
					if (tidies) tidied = now;
					try {
						await runtime.value.host.root(async (ctx) => {
							const { items } = await store.rows.conversations.page({}, 500, ctx);
							// Side by side: one project that takes long holds no other up.
							await Promise.all(
								items.map(async ({ list, workspace }) => {
									if (busy.has(list)) return;
									busy.add(list);
									try {
										const crew = await ctx.get(Crew, { list });
										if (tidies) await crew.tidy({ workspace, now: Date.now() }, ctx);
										await crew.tick({ workspace, now: Date.now() }, ctx);
									} catch (error) {
										if (!context.abortSignal?.aborted) reportError("tasks: looking after a project", error);
									} finally {
										busy.delete(list);
									}
								}),
							);
						}, context);
					} catch (error) {
						if (!context.abortSignal?.aborted) reportError("tasks: looking after the projects", error);
					}
				};
				const first = setTimeout(() => void pass(), Math.min(FIRST, EVERY));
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
