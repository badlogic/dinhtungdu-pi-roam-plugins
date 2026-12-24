// The two lists of sessions everything here reads: the latest, and the ones awake (working, failed, or with an answer
// the person hasn't seen). What a session's row says is what Pi's own sidebar says, by the same rule (`markOf`).
import { anyOf, attention, unread } from "@earendil-works/pi-roam/v1";
import { ReadAt, SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { studioPlugin } from "./plugin.ts";

const LATEST = [{ by: "touchedAt", dir: "desc" }] as const;

export const RecentSessions = studioPlugin.selection("recent", {
	kinds: [SessionWorkspace],
	depth: "below",
	sort: [...LATEST],
});

export const AwakeSessions = studioPlugin.selection("awake", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: anyOf(attention("working", "failed", "needs-you"), unread(ReadAt, SessionSummary.field("answeredAt"))),
	sort: [...LATEST],
});
