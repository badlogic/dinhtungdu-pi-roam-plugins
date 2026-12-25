// What a command that runs for a while is about, in a word, and since when: read from an agent's conversation as the
// page holds it. Everything in it is read as something that may not be there.
import type { ConversationView, LiveState } from "@earendil-works/pi-roam/v1/web";

/** Longer than this, it is worth a line (ms). */
export const WHILE = 60_000;

export type About = "tests" | "checks" | "builds" | "installs" | "searches" | "downloads" | "waits" | "command";

/** The first that fits says it: a test may build, a build may install. */
const KINDS: readonly (readonly [About, RegExp])[] = [
	["tests", /\b(test|tests|vitest|jest|pytest|playwright)\b|\.(test|spec)\./],
	["builds", /\b(build|compile|make|xcodebuild|docker\s+build|cargo\s+(run|build))\b/],
	["installs", /\b(install|npm\s+ci|npm\s+i|brew|apt-get|pip3?)\b/],
	["checks", /\b(tsc|lint|eslint|biome|check|mypy|clippy)\b/],
	["downloads", /\b(curl|wget|clone|fetch|pull|rsync|scp)\b/],
	["searches", /(^|[;&|(]\s*)(find|grep|rg|fd|du)\b/],
	["waits", /(^|[;&|(\n]\s*|do\s+)sleep\b/],
];

export const aboutOf = (command: string): About => KINDS.find(([, fits]) => fits.test(command))?.[0] ?? "command";

export type Running = { readonly call: string; readonly about: About; readonly since: number };

type Call = { readonly type?: string; readonly id?: string; readonly arguments?: { readonly command?: unknown } };

/** The oldest command that runs now, `seen` keeping when the page first saw one whose start nothing says. */
export function runningIn(view: unknown, seen: Map<string, number>, now: number): Running | undefined {
	const { docs, entries = [] } = (view ?? {}) as Partial<ConversationView>;
	const { tools = [], nestedTools = [] } = (docs?.["pi.live"] ?? {}) as LiveState;
	const isIt = ({ name, status }: { readonly name: string; readonly status: string }) =>
		name === "bash" && status === "running";
	const asked = entries.findLast(({ model }) => model?.[0]?.role === "assistant")?.model?.[0] as
		| { readonly timestamp?: number; readonly durationMs?: number; readonly content?: readonly Call[] }
		| undefined;
	const answered = asked?.timestamp === undefined ? undefined : asked.timestamp + (asked.durationMs ?? 0);
	const own = tools.find(isIt);
	const nested = nestedTools.find(isIt);
	const call = (own ?? nested)?.callId;
	if (call === undefined) return undefined;
	const command =
		own === undefined
			? nested?.arguments?.command
			: asked?.content?.find(({ id }) => id === call)?.arguments?.command;
	const first = own !== undefined || nestedTools[0]?.callId === call ? answered : undefined;
	const since = first ?? seen.get(call) ?? now;
	seen.set(call, since);
	return { call, about: aboutOf(typeof command === "string" ? command : ""), since };
}
