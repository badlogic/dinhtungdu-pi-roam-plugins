// What other plugins' server code asks of a session's checks. It checks no caller: whose session it is and who asks are
// the calling plugin's to know.
import { method, obj, SessionId } from "@earendil-works/pi-roam/v1";
import { Outcome, Standing } from "./contract.ts";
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
