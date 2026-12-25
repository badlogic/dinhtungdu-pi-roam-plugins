// The replies on the page: a part of every composer, their switch in a conversation's menu, and the texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { CodingRailActions } from "@earendil-works/pi-roam/v1/web/coding";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { messages } from "./messages.ts";
import { ReplyPills } from "./pills.tsx";
import { repliesPlugin } from "./plugin.ts";
import { KeepsChoice, SWITCH } from "./switch.tsx";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "below", part: repliesPlugin.id("pills"), component: ReplyPills });
	pageHold(self, KeepsChoice);
	self.contribute(CodingRailActions, SWITCH);
	self.contribute(Translations, messages.translations);
});
