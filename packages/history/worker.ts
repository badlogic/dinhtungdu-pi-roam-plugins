// The history tool on a session's worker, while the nearest history tools thing has it on.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { switchedTools, switchesTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { HistoryKind, SWITCHES } from "./contract.ts";
import { DESCRIPTION, INSTRUCTIONS, readTool } from "./read.ts";

export default defineFacet((_host, self) => {
	switchedTools(self, HistoryKind, [readTool()]);
	switchesTools(self, HistoryKind, {
		description: DESCRIPTION,
		instructions: INSTRUCTIONS,
		names: SWITCHES,
		seed: "Session history",
	});
});
