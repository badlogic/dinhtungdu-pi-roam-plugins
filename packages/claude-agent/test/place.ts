// A Claude Code for a Pi under test, and for the workers it starts: the real one, signed in with a made-up key at a
// stand-in for Anthropic's server, everything it keeps in a folder of its own.
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { anthropic, type Body, type Reply } from "./anthropic.ts";
import { CLAUDE } from "./rig.ts";

export async function place(reply: (body: Body, nth: number) => Reply, signedIn = true) {
	const top = realpathSync(mkdtempSync(join(tmpdir(), "claude-agent-pi-")));
	const server = await anthropic(reply);
	const before = { ...process.env };
	Object.assign(process.env, {
		...{ ANTHROPIC_BASE_URL: server.url, CLAUDE_CONFIG_DIR: top, CLAUDE_AGENT_KEPT: join(top, "kept") },
		...{ CLAUDE_AGENT_PROGRAM: CLAUDE, ...(signedIn ? { ANTHROPIC_API_KEY: "made-up" } : {}) },
	});
	return {
		top,
		server,
		/** As if the person had signed in by now: a Pi asks anew. */
		signIn: () => {
			process.env.ANTHROPIC_API_KEY = "made-up";
		},
		close: () => {
			server.close();
			process.env = before;
			rmSync(top, { recursive: true, force: true, maxRetries: 5 });
		},
	};
}

/** The requests of the conversation itself, not of what Pi or a plugin asks beside it. */
export const talked = (asked: readonly Body[]) => asked.filter(({ tools }) => (tools?.length ?? 0) > 0);
