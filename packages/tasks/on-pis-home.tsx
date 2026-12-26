// What Studio's Home shows of the projects (`at-home.ts`): each that has a conversation or pieces is one row, by its own
// name, and stands for its conversation and all its pieces' sessions. A press opens it as a press in the sidebar does.
import { PI_WORKSPACE, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	FolderIcon,
	useHeldEach,
	useLinks,
	useMessages,
	useSelection,
	useTargetNames,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo } from "react";
import { type HomeRow, homeRows } from "./at-home.ts";
import { AllWork, type TasksId, TasksKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { tasksPlugin } from "./plugin.ts";
import { standsAt } from "./stands.ts";

const READ = ["tasks", "conversation", "decisions"] as const;
const NONE = [] as const;
const LIST = { workspace: PI_WORKSPACE, screen: tasksPlugin.id("on-home") };

function OnHome({ onRows }: { readonly onRows: (rows: readonly HomeRow[]) => void }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const all = useSelection(AllWork, LIST);
	const listed = all.kind === "ready" ? all.rows : NONE;
	const holds = useHeldEach(
		TasksKind.contract,
		useMemo(() => listed.map(({ row, parent }) => ({ workspace: parent, thing: row as TasksId })), [listed]),
		READ,
	);
	const names = useTargetNames({ workspaces: useMemo(() => listed.map(({ parent }) => parent), [listed]) });
	const loading = all.kind === "loading" || names.loading || holds.some(({ kind }) => kind === "loading");
	const rows = listed.flatMap(({ row, parent }, at): HomeRow[] => {
		const hold = holds[at];
		const project = names.workspaces.get(parent);
		if (hold?.kind !== "ready" || project === undefined) return [];
		const { tasks, conversation, decisions } = hold.held.data;
		if (conversation === null && tasks.length === 0) return [];
		const stands = standsAt(tasks, decisions);
		const line =
			stands.what === "question"
				? stands.count === 1
					? stands.words
					: t("manyQuestions", stands.count)
				: stands.what === "piece"
					? stands.count === 1
						? t("pieceNeeds", stands.words)
						: t("piecesNeed", stands.count)
					: stands.what === "work"
						? stands.count === 1
							? stands.words
							: t("piecesWork", stands.count)
						: undefined;
		return [
			{
				id: row,
				name: project.name,
				Icon: FolderIcon,
				href: links.href({ kind: "workspace", workspace: parent }, { kind: "app", app: CodingApp }),
				when: stands.when,
				at: stands.at,
				...(line === undefined ? {} : { line }),
				...(conversation === null ? {} : { session: conversation }),
				holds: tasks.flatMap(({ session }): WorkspaceId[] => (session === null ? [] : [session])),
			},
		];
	});
	// Told again only when something of it changed.
	const told = JSON.stringify(rows);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `told` is what `rows` say.
	useEffect(() => {
		if (!loading) onRows(rows);
	}, [onRows, loading, told]);
	return null;
}

export const ON_PIS_HOME = homeRows(tasksPlugin.name, OnHome);
