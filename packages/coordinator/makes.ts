// Whether the reader may make something in a place, asked before a control for it shows (`useMayMakeIn`).

import { mayMake, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useWatch, useWorkspace } from "@earendil-works/pi-roam/v1/web";

const NO_READ = [] as const;

/** Whether the reader may make one of `Kind` in `workspace`; `false` until known. */
export function useMayMakeIn(workspace: WorkspaceId, Kind: Parameters<typeof mayMake>[1]): boolean {
	const hold = useWorkspace(workspace, NO_READ);
	const makes = useWatch(hold.kind === "ready" ? hold.held.can.present?.makes : undefined);
	return makes !== undefined && mayMake(makes, Kind);
}
