// What other plugins' server code asks for: to start a session's app, use it, read what is kept of it, and stop it. It
// checks no caller: whose session it is and who asks are the calling plugin's to know.
import { method, nullable, obj, SessionId, str } from "@earendil-works/pi-roam/v1";
import { Begin, Found, Run, Started, Steps, Used } from "./contract.ts";
import { drivePlugin } from "./plugin.ts";

const ofSession = obj({ session: SessionId });

export const Drive = drivePlugin.local("drive", {
	version: 1,
	params: {},
	members: {
		/** How the project in the session's folder starts. */
		find: method(ofSession, Found),
		/** Starts it, and answers once it can be used. It goes on until `stop`, or until nobody used it for ten minutes. */
		start: method(obj({ session: SessionId, begin: Begin }), Started),
		/** Does steps in turn, up to the first that can't be done. */
		use: method(obj({ session: SessionId, steps: Steps }), Used),
		/**
		 * What is kept of a run, with its pictures and its film as files on the session's machine: of the one going on
		 * or the last (`run` is `""`), or of one by its id. Kept for two weeks, thirty at most: copy what is to stay.
		 */
		record: method(obj({ session: SessionId, run: str() }), nullable(Run)),
		/** Ends it, and answers the whole of it with its film; `null`: nothing ran. */
		stop: method(ofSession, nullable(Run)),
	},
});
