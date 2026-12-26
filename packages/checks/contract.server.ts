// What other plugins' server code asks of a session's proof and its commands. It checks no caller: whose session it is and who asks are
// the calling plugin's to know.
import { arr, bool, method, obj, opt, SessionId } from "@earendil-works/pi-roam/v1";
import { Outcome, PointBrief, Points, Standing } from "./contract.ts";
import { checksPlugin } from "./plugin.ts";

const ofSession = obj({ session: SessionId });

export const Checks = checksPlugin.local("checks", {
	version: 1,
	params: {},
	members: {
		/** Whether the files as they are this moment passed. `none`: the project names no commands. */
		standing: method(ofSession, obj({ standing: Standing })),
		/** Runs them now, to the end though the caller leaves, and answers how it went. */
		run: method(ofSession, Outcome),
	},
});

/** What should be true when a session's work is done, and whether that was seen in the running app. */
export const Proof = checksPlugin.local("proof", {
	version: 1,
	params: {},
	members: {
		/**
		 * Says what done means for its work: the whole list, in order, each a sentence a person could check. What was tried
		 * of a point stays with it while its words do. Refused for one that leaves out a point that failed.
		 */
		say: method(obj({ session: SessionId, points: Points })),
		/**
		 * The points, and how each stands for the files as they are this moment. `trying`: they are being tried, or wait for
		 * their turn.
		 */
		points: method(ofSession, obj({ points: arr(PointBrief), trying: bool() })),
		/**
		 * Asks for them to be proven now, by an agent begun for that. It happens by itself when the session's agent says its
		 * work is done, so this is for once more, or where the project's switch is off. What failed goes back to that agent.
		 * With `by`, another session proves them instead: one begun for that, which had no part in the work. From here on its
		 * agent reads them and puts down how each went, on the files as they are when it first reads them. Refused for the
		 * session itself, and for one with points of its own.
		 */
		prove: method(obj({ session: SessionId, by: opt(SessionId) })),
	},
});
