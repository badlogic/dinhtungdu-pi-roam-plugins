// `read`: another session's transcript as its agent saw it, tool calls, results and errors included, so one session can
// debug another. The server reads it (`history.ts`) after checking this session's agents' own role there: Read on that
// session's agent, Viewer. Without it the refusal says how to ask a person for it.
import { agentTool, Workspace } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { READ } from "./contract.ts";
import { HistoryRead, Read, ReadFrom } from "./own.ts";

const ELEVATE = agentTool(Workspace.name, "ask_elevation");
const WORKSPACES = agentTool(Workspace.name, "workspaces");

export const DESCRIPTION =
	"Session history: read another session's transcript, with its tool calls and errors, to debug it.";

export const INSTRUCTIONS =
	`You read a session where your agents have a role (${WORKSPACES} lists those). For one you can't read, don't tell ` +
	`the person you can't: ask them with ${ELEVATE} for the project it is in, saying why, then read it.`;

export function readTool() {
	return defineTool({
		name: READ,
		description:
			"Reads another session's transcript as its agent had it: messages, tool calls with their arguments, tool results " +
			"and errors, oldest first. The newest by default; `entry` for one with those around it, `before` to page back. " +
			`Refused where your agents have no role there: then ask the person with ${ELEVATE}.`,
		parameters: ReadFrom,
		structuredOutputSchema: Read,
		replay: "safe",
		execute: async (args, _api, context) =>
			answered(await chord(async (ctx) => (await ctx.get(HistoryRead, {})).read(args, ctx), context)),
	});
}
