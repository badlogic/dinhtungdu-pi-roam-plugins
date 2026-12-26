// Whether a person has the line under the message box on phones too: Pi keeps it with their preferences.
import { bool } from "@earendil-works/pi-roam/v1";
import { studioPlugin } from "./plugin.ts";

export const LineShown = studioPlugin.preference<boolean>("line-shown", { version: 1, schema: bool(), default: false });
