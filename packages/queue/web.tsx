// The queue on the page: Send can be held, on every page, and every composer of a session shows what waits over its field.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { InComposer } from "./in-composer.tsx";
import { messages } from "./messages.ts";
import { queuePlugin } from "./plugin.ts";
import { SendHolds } from "./send-hold.tsx";

export default defineFacet((_host, self) => {
	pageHold(self, SendHolds);
	composerPart(self, { slot: "attach", part: queuePlugin.id("in-composer"), component: InComposer });
	self.contribute(Translations, messages.translations);
});
