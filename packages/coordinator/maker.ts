// The plugin as the maker of the sessions it makes: an automated source, which gets no role on them, so who may use a
// thread is the workspace's to say.

import type { Source } from "@earendil-works/pi-roam/v1";
import { coordinatorPlugin } from "./plugin.ts";

/** The plugin as a maker. */
export const MAKER: Source = { kind: "plugin", plugin: coordinatorPlugin.name };
