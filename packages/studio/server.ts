// The lists the page reads.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveSelections } from "@earendil-works/pi-roam/v1/server";
import { AwakeSessions, MadeThings, RecentSessions } from "./sessions.ts";

export default defineFacet((host) => {
	serveSelections(host, [RecentSessions, AwakeSessions, MadeThings]);
});
