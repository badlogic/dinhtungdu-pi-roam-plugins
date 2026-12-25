// The tour on the page: a pane beside a session's conversation, and the texts.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, type RouteShape, StepsIcon } from "@earendil-works/pi-roam/v1/web";
import { SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { messages } from "./messages.ts";
import { TourPane } from "./pane.tsx";
import { PILLS, TourPaneToken } from "./pill.ts";
import { offered } from "./pills.web.ts";

/** The step it shows is in the address, so a reload keeps it and, on a desktop, Back goes
 * back a step (a phone's goes to the chat, as from any pane of Pi's); none is the overview. */
const stepRoute: RouteShape<number | undefined> = {
	parse: ([step, ...inner]) => {
		if (step === undefined) return { value: undefined, inner: [] };
		return /^[1-9]\d{0,2}$/.test(step) ? { value: Number(step), inner } : undefined;
	},
	format: (step) => (step === undefined ? [] : [String(step)]),
};

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({
			token: TourPaneToken,
			title: messages.message("title"),
			icon: StepsIcon,
			component: TourPane,
			route: stepRoute,
			// Drawn again it would read the change anew and lose a comment being written.
			keepMounted: true,
		}),
	]);
	collect(self, Components, offered(PILLS));
	self.contribute(Translations, messages.translations);
});
