// The microphone in every composer, and for other plugins a way to begin with it.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { BeginDictation } from "./begin.ts";
import { Begin, Dictate } from "./dictate.tsx";
import { messages } from "./messages.ts";
import { dictationPlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "controls", part: dictationPlugin.id("dictate"), component: Dictate });
	self.contribute(Components, [componentOf(BeginDictation, Begin)]);
	self.contribute(Translations, messages.translations);
});
