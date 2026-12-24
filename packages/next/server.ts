// The list the page reads.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveSelections } from "@earendil-works/pi-roam/v1/server";
import { Waiting } from "./waiting.ts";

export default defineFacet((host) => {
	serveSelections(host, [Waiting]);
});
