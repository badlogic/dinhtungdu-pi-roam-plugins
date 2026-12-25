// The way to a project's tasks: a button under the message box where a session of it is begun. The first press makes the
// list.
import { Chip } from "@earendil-works/elanor-react";
import { mayMake, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import {
	ErrorLine,
	TaskAltIcon,
	useAction,
	useLinks,
	useMakeIn,
	useMessages,
	useThings,
	useWatch,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { TasksKind } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./tasks.module.css";

export function OpenTasks({ where }: ComposerButtonProps) {
	return where.session === undefined ? <OfPlace workspace={where.workspace} /> : null;
}

const READ = ["info"] as const;

function OfPlace({ workspace }: { readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const makeIn = useMakeIn();
	const action = useAction();
	const place = useWorkspace(workspace, READ);
	const makes = useWatch(place.kind === "ready" ? place.held.can.present?.makes : undefined);
	const lists = useThings(workspace, { kind: TasksKind });
	if (place.kind !== "ready" || lists.kind !== "ready" || place.held.data.info.kind !== Project.name) return null;
	// The project's own before one that comes down to it from above.
	const list = lists.rows.findLast((row) => !row.hidden);
	if (list === undefined && (makes === undefined || !mayMake(makes, TasksKind))) return null;
	const open = async () => {
		if (list !== undefined) return links.open({ kind: "thing", workspace, thing: list.thing });
		const made = await action.run((ctx) => makeIn(workspace, TasksKind, { name: t("tasks"), input: {} }, ctx));
		if (made.kind === "done") links.open({ kind: "thing", workspace, thing: made.value.thing });
	};
	return (
		<>
			<Chip.Root
				className={styles.open}
				data-tung-tasks-open=""
				render={<button disabled={action.pending} onClick={() => void open()} type="button" />}
				variant="soft"
			>
				<TaskAltIcon />
				{t("tasks")}
			</Chip.Root>
			<ErrorLine text={action.error} />
		</>
	);
}
