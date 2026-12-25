// The sessions a person began on their own in a project, as the page reads them.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useSelection } from "@earendil-works/pi-roam/v1/web";
import { markOf } from "@earendil-works/pi-roam/v1/web/sessions";
import { useMemo } from "react";
import type { Task } from "./contract.ts";
import { tasksPlugin } from "./plugin.ts";
import { AwakeInProject, type Other } from "./sessions.ts";

const NONE: readonly Other[] = [];

/** Those up in project `workspace`, but for its conversation and its pieces' own sessions: the newest first. */
export function useOthers(
	workspace: WorkspaceId,
	tasks: readonly Task[],
	conversation: WorkspaceId | null,
): readonly Other[] {
	const found = useSelection(AwakeInProject, { workspace, screen: tasksPlugin.id("home") });
	const rows = found.kind === "ready" ? found.rows : undefined;
	return useMemo(() => {
		if (rows === undefined) return NONE;
		const known = new Set<string | null>([conversation, ...tasks.map(({ session }) => session)]);
		return rows.flatMap((row): Other[] => {
			if (known.has(row.row)) return [];
			const mark = row.attention === "needs-you" ? "unread" : markOf(row);
			if (mark === "idle") return [];
			return [
				{
					session: row.row,
					name: row.name,
					state: mark === "working" ? "working" : "needs",
					failed: mark === "failed",
					at: row.touchedAt,
				},
			];
		});
	}, [rows, tasks, conversation]);
}
