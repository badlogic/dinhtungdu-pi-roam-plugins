// Limits on the page: what a command is about that runs for a while, and that a run was given up.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { composerPart, entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { GaveUpEntry } from "./contract.ts";
import { GaveUpSaid, LongRunHere } from "./long-run.tsx";
import { messages } from "./messages.ts";
import { limitsPlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "below", part: limitsPlugin.id("long"), component: LongRunHere });
	entryRenderer(self, GaveUpEntry, GaveUpSaid);
	self.contribute(Translations, messages.translations);
});
