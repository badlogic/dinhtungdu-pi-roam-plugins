// The worktrees on the page: a part of every message box, and the texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { WorktreeButton } from "./button.tsx";
import { messages } from "./messages.ts";
import { worktreesPlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "footer", part: worktreesPlugin.id("button"), component: WorktreeButton });
	self.contribute(Translations, messages.translations);
});
