// The history tools' switches on the server, as the harness keeps every tool kind's.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { HistoryKind, SWITCHES } from "./contract.ts";
import { historyPlugin } from "./plugin.ts";

const Switches = historyPlugin.thingValue(HistoryKind, "switches", switchesValue(SWITCHES));

export default defineFacet((host) => {
	serveToolSwitches(host, HistoryKind, SWITCHES, Switches);
});
