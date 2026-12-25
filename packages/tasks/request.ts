// A decision as Pi's own request, so that it waits in the Inbox and its count, and is answered there too. The session
// that needs it raises it (`worker.ts`), and Pi puts its card in that session's transcript. What the answer sets going is
// done here (`settling.ts`), so Pi tells the agent nothing of it.
import { editor, obj, str } from "@earendil-works/pi-roam/v1";
import { Question } from "./contract.ts";
import { messages } from "./messages.ts";
import { tasksPlugin } from "./plugin.ts";

/** The kind of the entry Pi puts in a transcript for a request's card. Pi has no name for it that a plugin could take. */
export const REQUEST_CARD = "pi.things.request";

/** As long as Pi keeps one open. */
const LONGEST = 90 * 24 * 60 * 60_000;

export const DecisionRequest = tasksPlugin.request("decision", {
	version: 1,
	input: Question,
	answer: obj({ text: str({ min: 1, max: 4_000 }) }),
	answeredBy: { atLeast: editor },
	raisedBy: "agents",
	workerRaise: true,
	notice: false,
	lasts: LONGEST,
	title: messages.message("decision"),
	describe: ({ question }) => question,
});
