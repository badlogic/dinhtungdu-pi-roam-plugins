// The replies on the page: a part of every composer, their switch in a conversation's menu, and the texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { CodingRailActions } from "@earendil-works/pi-roam/v1/web/coding";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { ARCHIVES } from "./archive.tsx";
import { PillActions } from "./contract.web.ts";
import { SaysDone } from "./done.tsx";
import { messages } from "./messages.ts";
import { ReplyPills } from "./pills.tsx";
import { repliesPlugin } from "./plugin.ts";
import { KeepsChoice, SWITCH } from "./switch.tsx";

export default defineFacet((host, self) => {
	host.serve(PillActions, {
		compose: (table) => new Map(table.flatMap(({ value }) => value).map((one) => [one.id, one] as const)),
	});
	self.contribute(PillActions, [ARCHIVES]);
	composerPart(self, { slot: "below", part: repliesPlugin.id("pills"), component: ReplyPills });
	pageHold(self, KeepsChoice);
	pageHold(self, SaysDone);
	self.contribute(CodingRailActions, SWITCH);
	self.contribute(Translations, messages.translations);
});
