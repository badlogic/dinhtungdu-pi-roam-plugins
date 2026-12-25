// The rest of what can be done about one piece, out of the way of its card.
import { Text } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import {
	ActionRow,
	ErrorLine,
	RowList,
	RowNote,
	RowSheet,
	TaskAltIcon,
	useAction,
	useLinks,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { Task } from "./contract.ts";
import { messages } from "./messages.ts";
import type { Run } from "./pieces.tsx";
import styles from "./work.module.css";

export function PieceSheet({
	piece,
	run,
	onClose,
}: {
	readonly piece: Task;
	readonly run: Run | undefined;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(run);
	const { id: task, state, session, note, brief } = piece;
	return (
		<RowSheet
			data={{ "data-tung-piece-sheet": String(task) }}
			Icon={TaskAltIcon}
			line={t(state)}
			onClose={onClose}
			title={piece.title}
		>
			{({ close }) => {
				const act = async (does: (ctx: Context) => Promise<unknown>) => {
					if ((await action.run(does)).kind === "done") close();
				};
				return (
					<>
						{note === "" ? null : <RowNote>{note}</RowNote>}
						<details className={styles.told}>
							<summary>{t("told")}</summary>
							<Text className={styles.brief}>{brief}</Text>
						</details>
						<ErrorLine text={action.error} />
						<RowList>
							{session === null ? null : (
								<ActionRow
									data={{ "data-tung-piece-session": session }}
									label={t("openSession")}
									onChoose={() => links.open({ kind: "workspace", workspace: session })}
								/>
							)}
							{run === undefined || state === "done" || state === "proposed" ? null : (
								<ActionRow
									disabled={action.pending}
									label={t("markDone")}
									onChoose={() => act((ctx) => run.done({ task }, ctx))}
									plain
								/>
							)}
							{run === undefined || session === null || state === "working" ? null : (
								<ActionRow
									disabled={action.pending}
									label={t("again")}
									onChoose={() => act((ctx) => run.again({ task }, ctx))}
									plain
								/>
							)}
							{run === undefined || state === "working" ? null : (
								<ActionRow
									danger
									data={{ "data-tung-piece-remove": "" }}
									disabled={action.pending}
									label={t("remove")}
									onChoose={() => act((ctx) => run.remove({ task }, ctx))}
								/>
							)}
						</RowList>
					</>
				);
			}}
		</RowSheet>
	);
}
