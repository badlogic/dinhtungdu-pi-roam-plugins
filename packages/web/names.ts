// The tools' names as a session's agents and its chat have them.
import { agentTool } from "@earendil-works/pi-roam/v1";
import { type ToolName, WebKind } from "./contract.ts";

export const NAMES = {
	search: agentTool(WebKind.name, "search"),
	open: agentTool(WebKind.name, "open"),
	read: agentTool(WebKind.name, "read"),
	check: agentTool(WebKind.name, "check"),
} as const satisfies Record<ToolName, string>;
