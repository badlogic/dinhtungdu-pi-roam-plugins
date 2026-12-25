// Where a session stands beside what was said in it, for whoever suggests what to do with it next: what the plugins that
// look after its work know. Each is asked if it is there, and left out if it isn't, fails or takes long.
import {
	type Ctx,
	type PiRoamPrincipal,
	type SessionId,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { TASKS, WorkStore } from "./tasks.ts";
import { isThere } from "./there.ts";
import { WORKTREES, Worktrees } from "./worktrees.ts";

/** The number a project's own conversation has in `tung.tasks`, in place of a piece's. */
const CONVERSATION = 0;
/** How long all of it may take (ms): replies come late else. */
const PATIENCE = 4_000;

export type Standing = {
	/** What a project's plugin has it for. */
	readonly part?: "conversation" | "piece";
	/** The files not committed and the commits not on the branch they came from, in its own copy. */
	readonly left?: { readonly dirty: number; readonly ahead: number };
};

/** What is known, a line for each. */
export function inLines(name: string, { part, left }: Standing): string[] {
	const lines = [`This session is called "${name}".`];
	if (part === "conversation")
		lines.push(
			"It is its project's one lasting conversation, from which the project's other sessions are run. It is never finished: never suggest to archive or end it.",
		);
	if (part === "piece") lines.push("It does one piece of its project's work, and is finished when that piece is.");
	if (left !== undefined)
		lines.push(
			left.dirty === 0 && left.ahead === 0
				? "Nothing of its work is left uncommitted or off the main branch in a copy of its own."
				: `In its own copy ${left.dirty} changed files are not committed and ${left.ahead} commits are not on the main branch: ending the session now would leave them behind.`,
		);
	return lines;
}

/** Where `session` stands, asked as the server. */
export async function standingOf(
	session: SessionId,
	runtime: Pick<ServerRuntime, "plugins">,
	server: Ctx<PiRoamPrincipal>,
): Promise<string[]> {
	const late = Promise.withResolvers<undefined>();
	const timer = setTimeout(() => late.resolve(undefined), PATIENCE);
	const known = <T>(asked: Promise<T>) => Promise.race([asked.catch(() => undefined), late.promise]);
	try {
		const [name, part, left] = await Promise.all([
			known(
				(async () => {
					const place = await server.get(Workspace, { workspace: session as string as WorkspaceId });
					return (await until(place.info, () => true, server)).name;
				})(),
			),
			known(
				(async () => {
					if (!isThere(runtime, TASKS)) return undefined;
					const { items } = await (await server.get(WorkStore, {})).rows.one.page({ session }, 1, server);
					const row = items[0];
					return row && (row.task === CONVERSATION ? "conversation" : "piece");
				})(),
			),
			known(
				(async () =>
					isThere(runtime, WORKTREES)
						? (await server.get(Worktrees, {})).standing({ session }, server)
						: undefined)(),
			),
		]);
		return name === undefined ? [] : inLines(name, { ...(part && { part }), ...(left && { left }) });
	} finally {
		clearTimeout(timer);
	}
}
