// The model provider kind people make, and what the page asks of the Claude Code on this machine.
import { editor, lit, obj, opt, Server, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { claudePlugin } from "./plugin.ts";

/**
 * How the Claude Code on this machine stands: `missing`, `signedOut`, or `signedIn` with a Claude plan (`plan` its name) or with a key or another way that is billed by use. Never who, nor a token.
 */
export const ClaudeCode = union([
	obj({ kind: lit("missing") }),
	obj({ kind: lit("signedOut") }),
	obj({ kind: lit("signedIn"), by: lit("plan"), plan: opt(str()) }),
	obj({ kind: lit("signedIn"), by: lit("use") }),
]);
export type ClaudeCode = Static<typeof ClaudeCode>;

/** Claude through the Claude Agent SDK. Made by an owner: it uses their own sign-in. */
export const ClaudeProvider = claudePlugin.thing("claude", {
	implements: ModelProvider,
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { claude: ClaudeCode },
	ticks: {},
	input: obj({}),
});

/** How the Claude Code on this machine stands, for an owner about to make a provider of it. */
export const ClaudeHere = claudePlugin.remote("here", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { claude: ClaudeCode },
});
