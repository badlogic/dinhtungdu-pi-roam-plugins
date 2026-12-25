// Which sessions are a project's own conversation, where the replies are off at first: `tung.tasks` knows. Without it
// there are none.
import {
	arr,
	awaitWithContext,
	type Context,
	type FacetHost,
	obj,
	type PiRoamPrincipal,
	type RefState,
	SessionId,
	type Static,
	str,
	WorkspaceId,
	withCancel,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { repliesPlugin } from "./plugin.ts";
import { TASKS, WorkStore } from "./tasks.ts";

/** At most as many, more than anyone has projects. */
const MAX = 1_000;
const All = arr(obj({ session: SessionId, project: WorkspaceId }));
type All = Static<typeof All>;

/** As Tasks tells it; it fails while Tasks isn't loaded. By its name, so it is there only while someone holds it. */
const Told = repliesPlugin.local("projects-told", { version: 1, params: { by: str() }, members: { all: All } });

/** The projects' conversations; none while Tasks isn't loaded. Not there before that is known, so nobody guesses. */
export const Projects = repliesPlugin.local("projects", { version: 1, params: {}, members: { all: All } });

export function serveProjects(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Told, (_params, self) => {
		const store = self.get(WorkStore, {});
		return {
			all: self.derive([self.liveQuery(store.rows.conversations, {}, { first: MAX })], ([{ rows }]) =>
				rows.map(({ session, workspace }) => ({ session, project: workspace })),
			),
		};
	});
	host.serve(Projects, (_params, self) => {
		const runtime = self.registry(ServerRuntime);
		const all = self.writable<All>([]);
		/** Whether Tasks is in this Pi and on: waiting for it where it isn't would be reported as a fault. */
		const isThere = () =>
			runtime.value.plugins
				.rows()
				.all.some(
					({ manifest, verdict, switch: turned }) =>
						manifest?.name === TASKS &&
						verdict.kind === "chosen" &&
						(turned?.kind === "required" || turned?.on === true),
				);
		let stop: (() => void) | undefined;
		/** Follows what Tasks tells, until `stop`. Resolves once it is known. */
		const follow = async (context: Context): Promise<void> => {
			const { context: open, cancel } = withCancel(context);
			// Held, not a dependency: this lives on without Tasks.
			const told = runtime.value.host.hold(Told, { by: TASKS }, open);
			stop = () => {
				stop = undefined;
				cancel();
				told.release();
			};
			const known = Promise.withResolvers<void>();
			const seen = (state: RefState) => {
				// While Tasks is loaded anew, what it said last holds.
				if (state.kind === "loading" || open.abortSignal?.aborted) return;
				all.set(state.kind === "live" ? told.all.value : []);
				known.resolve();
			};
			const states = await told.state.watch(open);
			seen(states.value);
			states.start(async (call) => {
				if (call.kind === "value") seen(call.value);
			});
			// It begins with Tasks' first word, which may never come.
			void told.all.watch(open).then(
				(list) => {
					seen(told.state.value);
					list.start(async () => seen(told.state.value));
				},
				() => {},
			);
			await awaitWithContext(known.promise, open);
		};
		self.open(
			async (context) => {
				try {
					if (isThere()) await follow(context);
				} catch (error) {
					stop?.();
					throw error;
				}
			},
			() => stop?.(),
		);
		// Tasks installed, removed, or turned on or off meanwhile.
		const plugins = self.follow((observer, context) => runtime.value.plugins.discovery(observer, context));
		self.on(plugins, async (_call, context) => {
			if (!isThere()) {
				stop?.();
				all.set([]);
			} else if (stop === undefined) await follow(context);
		});
		return { all: self.derive([all], ([now]) => now) };
	});
}
