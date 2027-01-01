// The history tools on the server: their switches, as the harness keeps every tool kind's, and the read a session's agents
// ask for (`history.ts`), which only a session's worker may call, for its own agents.
import { allow, constant, defineFacet, deny, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { HistoryKind, SWITCHES } from "./contract.ts";
import { readHistory } from "./history.ts";
import { HistoryRead } from "./own.ts";
import { historyPlugin } from "./plugin.ts";

const Switches = historyPlugin.thingValue(HistoryKind, "switches", switchesValue(SWITCHES));

export default defineFacet((host) => {
	serveToolSwitches(host, HistoryKind, SWITCHES, Switches);
	host.serve(
		HistoryRead,
		(_params, _principal, { session }, self) => {
			const runtime = self.registry(ServerRuntime);
			return {
				// As the server, after `readHistory` checked the agents' own role: a root call is checked by nobody.
				read: (args, ctx) => runtime.value.host.root((root) => readHistory(session, args, root), ctx),
			};
		},
		{ admit: workerOnly },
	);
});

/** Admits a session's worker with its session; anyone else is denied: the read is for a session's agents. */
function workerOnly(_params: object, principal: PiRoamPrincipal) {
	return constant(
		principal.kind === "worker" ? allow({ session: principal.session }) : deny("history: a session's agents only"),
	);
}
