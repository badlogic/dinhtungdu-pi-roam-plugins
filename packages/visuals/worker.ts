// The visuals on a session's worker: the agent people talk to is told how to draw in its answers.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { defineExtension, section } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionSettings, shownText } from "@earendil-works/pi-roam/v1/worker/harness";
import { AnswerOffers, offeredIn } from "./offers.ts";
import { PROMPT } from "./openui/prompt.ts";
import { visualsPlugin } from "./plugin.ts";

/** The section's tag in the prompt. */
const KEY = "visual_answers";

export default defineFacet((host, own) => {
	own.contribute(AnswerOffers, { offers: offeredIn });
	contribute(host, visualsPlugin.id("drawing"), (self) => {
		const settings = self.registry(SessionSettings);
		self.contribute(HarnessPlugins, [
			defineExtension({
				name: visualsPlugin.id("drawing"),
				sections: [
					section(KEY, ({ conversationId, shown }) => {
						const now = settings.value;
						// Not known yet: what was shown last, so the provider's prompt cache is kept.
						if (!now?.known) return shownText(shown, KEY);
						// A subagent answers the main agent, which reads words.
						return now.main === conversationKey(conversationId) ? PROMPT : undefined;
					}),
				],
			}),
		]);
	});
});
