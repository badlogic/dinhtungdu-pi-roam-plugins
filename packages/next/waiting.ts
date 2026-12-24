// The sessions that wait for the person: failed, asking, or with an answer not seen; the longest first.
import { anyOf, attention, unread } from "@earendil-works/pi-roam/v1";
import { ReadAt, SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { nextPlugin } from "./plugin.ts";

export const Waiting = nextPlugin.selection("waiting", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: anyOf(attention("failed", "needs-you"), unread(ReadAt, SessionSummary.field("answeredAt"))),
	sort: [{ by: "touchedAt", dir: "asc" }],
});
