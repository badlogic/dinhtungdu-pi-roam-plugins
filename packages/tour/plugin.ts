// The maker of the plugin's names, in a module of its own so every file declaring one imports it without a cycle.
import { plugin } from "@earendil-works/pi-roam/v1";

export const tourPlugin = plugin("tung.tour");

/** Its action on a pill over the message box, the same on the server and the page. */
export const TOUR_PILL = tourPlugin.id("open");
