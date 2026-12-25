// The tour on the server: only what a pill can do of it.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { offerPills } from "./pills.server.ts";

export default defineFacet((host) => offerPills(host));
