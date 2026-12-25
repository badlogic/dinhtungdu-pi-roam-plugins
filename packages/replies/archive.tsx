// Archive as a pill's action, as Pi's own in the sidebar's menu does it: by the person's rights at the place above, the
// page gone to that place first, so that it never shows a session that is away. And its way back.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ArchiveIcon, useLinks, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import type { Done, PillAction, Run } from "./contract.web.ts";
import { ARCHIVE } from "./ids.ts";
import { messages } from "./messages.ts";

const INFO = ["info"] as const;
const NO_READ = [] as const;

/** Archives sessions of `parent`, or takes them out again; `undefined`: the person may not, or it isn't known yet. */
function useMove(parent: WorkspaceId | undefined) {
	const hold = useWorkspace(parent, NO_READ);
	return hold.kind === "ready" ? hold.held.can.move : undefined;
}

export const ARCHIVES: PillAction = {
	id: ARCHIVE,
	title: messages.message("archive"),
	icon: ArchiveIcon,
	use: ({ session }) => {
		const workspace = session as string as WorkspaceId;
		const own = useWorkspace(workspace, INFO);
		const parent = own.kind === "ready" ? (own.held.data.info.parent ?? undefined) : undefined;
		const move = useMove(parent);
		const links = useLinks();
		if (move === undefined || parent === undefined) return undefined;
		return async (context) => {
			links.replace({ kind: "workspace", workspace: parent });
			await move.archiveWorkspace({ workspace, archived: true }, context);
			return archived(workspace, parent);
		};
	},
};

const archived = (workspace: WorkspaceId, parent: WorkspaceId): Done => ({
	said: messages.message("archived"),
	useUndo: (): Run | undefined => {
		const move = useMove(parent);
		const links = useLinks();
		if (move === undefined) return undefined;
		return async (context) => {
			await move.archiveWorkspace({ workspace, archived: false }, context);
			links.open({ kind: "workspace", workspace });
		};
	},
});
