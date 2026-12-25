// The Claude Code on the machine Pi runs on: where it is, and whether it is signed in, as it says itself. Nothing here
// reads, keeps or passes on a sign-in.
import { homedir } from "node:os";
import { BACKGROUND_CONTEXT, type Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import type { ClaudeCode } from "./contract.ts";
import { PROGRAM } from "./program.ts";

/** Where it is installed, also where Pi was started without a person's shell. */
const PLACES = [
	`${homedir()}/.local/bin`,
	...(process.env.PATH ?? "").split(":").filter((place) => place !== ""),
	"/opt/homebrew/bin",
	"/usr/local/bin",
];

export type Found = { readonly claude: ClaudeCode; readonly program?: string };

const PATIENCE = 10_000;

export class Finder {
	readonly #env: ExecutionEnv;
	readonly #given: string | undefined;

	constructor(env: ExecutionEnv, given: string | undefined = process.env[PROGRAM]) {
		this.#env = env;
		this.#given = given;
	}

	async look(context: Context = BACKGROUND_CONTEXT): Promise<Found> {
		const program = await this.#program(context);
		if (program === undefined) return { claude: { kind: "missing" } };
		let out = "";
		const onOutput = (text: string) => {
			out += text;
		};
		// Signed out it says so and ends with a 1.
		const ran = await this.#env.exec([program, "auth", "status", "--json"], { timeout: PATIENCE, onOutput }, context);
		return ran.ok ? { claude: read(out), program } : { claude: { kind: "missing" } };
	}

	async #program(context: Context): Promise<string | undefined> {
		for (const program of this.#given === undefined ? PLACES.map((place) => `${place}/claude`) : [this.#given]) {
			const there = await this.#env.exists(program, context);
			if (there.ok && there.value) return program;
		}
		return undefined;
	}
}

/** What `claude auth status --json` said. */
export function read(out: string): ClaudeCode {
	let said: { loggedIn?: unknown; authMethod?: unknown; subscriptionType?: unknown };
	try {
		said = JSON.parse(out);
	} catch {
		return { kind: "signedOut" };
	}
	// A key's helper is in the person's settings, and those are left out here.
	if (said.loggedIn !== true || said.authMethod === "api_key_helper") return { kind: "signedOut" };
	if (said.authMethod !== "claude.ai" && said.authMethod !== "oauth_token") return { kind: "signedIn", by: "use" };
	const { subscriptionType: plan } = said;
	return typeof plan === "string" && plan !== ""
		? { kind: "signedIn", by: "plan", plan: `${plan[0]?.toUpperCase()}${plan.slice(1)}` }
		: { kind: "signedIn", by: "plan" };
}
