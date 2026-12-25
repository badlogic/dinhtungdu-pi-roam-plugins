// What Replies takes from other plugins' server code: what they know of a session that a suggestion should build on, and
// the sessions where the replies are off until a person turns them on. Each contributes its own and is named nowhere
// here; with this plugin off nothing reads it.
import type { Ctx, PiRoamPrincipal, SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { repliesPlugin } from "./plugin.ts";

/**
 * Says where `session` stands, a plain sentence for each thing known ("Three files are not committed"), for the model
 * that suggests what to say next; none where there is nothing to say of it. It is asked as the server, after an
 * answer; one that fails or takes longer than four seconds is left out.
 */
export type SessionLines = { lines(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<readonly string[]> };
export const SessionLines = repliesPlugin.registry<SessionLines, readonly SessionLines[]>("session-lines", {
	version: 1,
});

/**
 * Sessions in which the replies are off until a person turns them on there, live. `row`: the place whose row in the
 * sidebar stands for the session, where it has none of its own: the replies' switch is in that row's menu then.
 */
export type OffAtFirst = readonly { readonly session: SessionId; readonly row?: WorkspaceId }[];
export const OffAtFirst = repliesPlugin.registry<OffAtFirst, OffAtFirst>("off-at-first", { version: 1 });
