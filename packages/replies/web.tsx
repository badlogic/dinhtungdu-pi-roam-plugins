// The replies on the page: a part of every composer, and the texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { useLayoutEffect } from "react";
import { messages } from "./messages.ts";
import { ReplyPills } from "./pills.tsx";
import { repliesPlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "below", part: repliesPlugin.id("pills"), component: ReplyPills });
	pageHold(self, TakesNextSteps);
	self.contribute(Translations, messages.translations);
});

/** Tells the page that next steps have their place here, so an answer that brings its own leaves them out. */
function TakesNextSteps() {
	useLayoutEffect(() => {
		const { dataset } = document.documentElement;
		dataset.tungNextSteps = "";
		return () => {
			delete dataset.tungNextSteps;
		};
	}, []);
	return null;
}
