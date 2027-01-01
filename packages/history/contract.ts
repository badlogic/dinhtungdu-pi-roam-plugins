// The history tools kind (`tung.history.tools`): whether a session's agents get `read`, one switch. Seeded in Pi, so every
// session has it unless a place hides it or a nearer one overrides it. Which session an agent may read is never this kind's
// to say: Pi decides by the agents' own role there (Read on its agent, Viewer).
import { agentTool, type IdOf } from "@earendil-works/pi-roam/v1";
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { historyPlugin } from "./plugin.ts";

export const SWITCHES = ["read"] as const;

export const HistoryKind = historyPlugin.thing("tools", toolSwitches(SWITCHES, "Session history"));
export type HistoryId = IdOf<typeof HistoryKind>;

export const READ = agentTool(HistoryKind.name, "read");
