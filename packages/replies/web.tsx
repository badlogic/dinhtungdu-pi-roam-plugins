// The replies on the page: a part of every composer, and the texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { messages } from "./messages.ts";
import { ReplyPills } from "./pills.tsx";
import { repliesPlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "below", part: repliesPlugin.id("pills"), component: ReplyPills });
	self.contribute(Translations, messages.translations);
});
