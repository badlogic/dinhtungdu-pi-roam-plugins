// The sessions of a project that are up: at work, stopped by a failure, or with something the person hasn't seen. The
// home shows them all, whoever began them. What a session's row says is what Pi's own sidebar says, by the same rule.
import { anyOf, attention, type EpochMs, unread, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ReadAt, SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { tasksPlugin } from "./plugin.ts";

export const AwakeInProject = tasksPlugin.selection("awake", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: anyOf(attention("working", "failed", "needs-you"), unread(ReadAt, SessionSummary.field("answeredAt"))),
	sort: [{ by: "touchedAt", dir: "desc" }],
});

/** A session someone began on their own, as the home shows it beside the project's pieces. */
export type Other = {
	readonly session: WorkspaceId;
	readonly name: string;
	/** `needs`: it asks, failed, or has an answer not seen yet. */
	readonly state: "needs" | "working";
	readonly failed: boolean;
	/** When something last happened in it (epoch ms). */
	readonly at: EpochMs;
};
