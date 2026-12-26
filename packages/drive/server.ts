// Driving on the server: its tools' switches, the runs, what a session's own agent asks, and what other plugins may.
import { allow, BACKGROUND_CONTEXT, constant, contribute, defineFacet, deny } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { Drive } from "./contract.server.ts";
import { AgentDrive, AppTools, SWITCHES } from "./contract.ts";
import { Hands, serveHands } from "./hands.ts";
import { drivePlugin } from "./plugin.ts";
import { serveStore } from "./store.ts";

const Switches = drivePlugin.thingValue(AppTools, "switches", switchesValue(SWITCHES));

export default defineFacet((host) => {
	serveToolSwitches(host, AppTools, SWITCHES, Switches);
	serveStore(host);
	serveHands(host);
	contribute(host, drivePlugin.id("held"), (self) => void self.get(Hands, {}));
	host.serve(Drive, (_params, self) => {
		const hands = self.get(Hands, {});
		return {
			find: (asked, ctx) => hands.find(asked, ctx),
			start: ({ session, begin }, ctx) => hands.start({ session, conversation: "", begin }, ctx),
			use: (asked, ctx) => hands.use(asked, ctx),
			record: (asked, ctx) => hands.record(asked, ctx),
			stop: (asked, ctx) => hands.stop(asked, ctx),
		};
	});
	host.serve(
		AgentDrive,
		({ session }, _principal, _admitted, self) => {
			const hands = self.get(Hands, {});
			// The worker holds this while its agent has an app: without the worker nobody is left to use it.
			self.open(
				async () => undefined,
				() => void hands.ended({ session, conversation: "" }, BACKGROUND_CONTEXT).catch(() => undefined),
			);
			return {
				find: (_args, ctx) => hands.find({ session }, ctx),
				start: (asked, ctx) => hands.start({ session, ...asked }, ctx),
				use: ({ steps }, ctx) => hands.use({ session, steps }, ctx),
				stop: (_args, ctx) => hands.stop({ session }, ctx),
				ended: ({ conversation }, ctx) => hands.ended({ session, conversation }, ctx),
			};
		},
		{
			admit: ({ session }, principal) =>
				constant(
					principal.kind === "worker" && principal.session === session
						? allow({})
						: deny("drive: only the session itself"),
				),
		},
	);
});
