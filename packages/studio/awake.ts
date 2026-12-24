// Who is awake, as the page reads it: one list, shared by the sidebar, the title bar, the tabs and the overview.
import { PI_WORKSPACE, type SelectionRow, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useSelection } from "@earendil-works/pi-roam/v1/web";
import { markOf, type RowStatus } from "@earendil-works/pi-roam/v1/web/sessions";
import { useMemo } from "react";
import type { Mood } from "./creature.tsx";
import { studioPlugin } from "./plugin.ts";
import { AwakeSessions } from "./sessions.ts";

export type SessionRow = SelectionRow<WorkspaceId>;

const HERE = { workspace: PI_WORKSPACE, screen: studioPlugin.id("awake") };
const NONE: readonly SessionRow[] = [];

export function moodOf(row: RowStatus): Mood {
	if (row.attention === "needs-you") return "wants";
	switch (markOf(row)) {
		case "working":
			return "working";
		case "unread":
			return "wants";
		case "failed":
			return "failed";
		case "idle":
			return "asleep";
	}
}

/** The sessions awake, the latest first. */
export function useAwake(): readonly SessionRow[] {
	const found = useSelection(AwakeSessions, HERE);
	return found.kind === "ready" ? found.rows : NONE;
}

/** How session `id` is, by what is awake: anything else sleeps. */
export function useMood(id: string | undefined): Mood {
	const rows = useAwake();
	return useMemo(() => {
		const row = rows.find((each) => each.row === id);
		return row === undefined ? "asleep" : moodOf(row);
	}, [rows, id]);
}
