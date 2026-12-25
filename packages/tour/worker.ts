// The tours on a session's worker: the object the page asks, and the task that makes one.
import { contribute, defineFacet, until } from "@earendil-works/pi-roam/v1";
import { admitBySessionAccess, defineExtension, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, type OpenHarness, SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { TourHere } from "./contract.ts";
import { begin, maker, marksNow, type Worker } from "./maker.ts";
import { tourPlugin } from "./plugin.ts";
import { differing } from "./read.ts";
import { Store, serveStore } from "./store.ts";

export default defineFacet((host) => {
	serveStore(host);
	// Lives as long as the worker: a tour being made has its store with no page open.
	let worker: Worker | undefined;
	contribute(host, tourPlugin.id("making"), (self) => {
		const harness = self.registry(SessionHarness);
		const runtime = self.registry(WorkerRuntime);
		const own: Worker = {
			runtime: () => runtime.value,
			harness: (context) => until(harness, (open) => open !== undefined, context) as Promise<OpenHarness>,
			store: self.get(Store, {}),
		};
		self.open(
			async () => {
				worker = own;
			},
			() => {
				if (worker === own) worker = undefined;
			},
		);
		self.contribute(HarnessPlugins, [defineExtension({ name: tourPlugin.id("making"), tasks: [maker(own)] })]);
	});
	host.serve(
		TourHere,
		({ conversation }, _principal, _admitted, self) => {
			const store = self.get(Store, {});
			const kept = store.kept.at(conversation);
			const ready = () => {
				if (worker === undefined) throw new Error("tour: the session's worker is not ready");
				return worker;
			};
			return {
				now: () => self.derive([kept], ([{ now }]) => now),
				make: async () => {
					await begin(ready(), conversation);
					return null;
				},
				since: async (_args, ctx) => {
					const then = await store.kept.get(conversation, ctx);
					if (then === undefined || then.now.tour === null) return [];
					const read = await marksNow(ready(), conversation, ctx);
					// No change any more, or another repository's: the tour isn't shown, so nothing is to be said of it.
					if (read === undefined || read.change.root !== then.now.tour.root) return [];
					return differing(then.marks, read.marks);
				},
			};
		},
		{ admit: admitBySessionAccess(TourHere) },
	);
});
