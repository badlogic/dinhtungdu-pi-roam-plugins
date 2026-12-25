// One task: what it was told, what it last said, and what a person can do about it.
import { Button, Text, TextArea } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import { ActionRow, ErrorLine, RowList, useAction, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import type { Task } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./tasks.module.css";
import type { Run } from "./tasks-screen.tsx";

export function TaskSheet({
	task,
	run,
	close,
}: {
	readonly task: Task;
	readonly run: Run | undefined;
	readonly close: () => void;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(run);
	const [text, setText] = useState("");
	const [said, setSaid] = useState("");
	const { id, state, session, note, brief } = task;
	const act = async (does: (ctx: Context) => Promise<unknown>) => {
		if ((await action.run(does)).kind === "done") close();
	};
	return (
		<div className={styles.form} data-tung-task-sheet={id}>
			<span className={styles.quiet}>{t(state)}</span>
			{note === "" ? null : <Text className={styles.said}>{note}</Text>}
			{said === "" ? null : <Text>{said}</Text>}
			{state === "needs" && session !== null && run !== undefined ? (
				<>
					<TextArea
						aria-label={t("answerPlaceholder")}
						data-tung-task-answer=""
						maxLength={20_000}
						onChange={(event) => setText(event.currentTarget.value)}
						placeholder={t("answerPlaceholder")}
						rows={3}
						value={text}
					/>
					<div>
						<Button
							data-tung-task-send=""
							disabled={text.trim() === ""}
							hierarchy="primary"
							onClick={() => act((ctx) => run.answer({ task: id, text: text.trim() }, ctx))}
							pending={action.pending}
						>
							{t("answer")}
						</Button>
					</div>
				</>
			) : null}
			{state === "review" && run !== undefined ? (
				<div>
					<Button
						data-tung-task-land=""
						hierarchy="primary"
						onClick={async () => {
							const done = await action.run((ctx) => run.land({ task: id }, ctx));
							if (done.kind !== "done") return;
							if (done.value.landed) close();
							else setSaid(t("landConflict"));
						}}
						pending={action.pending}
					>
						{t("land")}
					</Button>
				</div>
			) : null}
			<ErrorLine text={action.error} />
			<details className={styles.told}>
				<summary>{t("briefLabel")}</summary>
				<Text className={styles.said}>{brief}</Text>
			</details>
			<RowList>
				{session === null ? null : (
					<ActionRow
						data={{ "data-tung-task-session": session }}
						label={t("openSession")}
						onChoose={() => links.open({ kind: "workspace", workspace: session })}
					/>
				)}
				{run === undefined || state === "done" || state === "waiting" ? null : (
					<ActionRow
						disabled={action.pending}
						label={t("markDone")}
						onChoose={() => act((ctx) => run.done({ task: id }, ctx))}
						plain
					/>
				)}
				{run === undefined || state === "waiting" || state === "working" ? null : (
					<ActionRow
						disabled={action.pending}
						label={t("again")}
						onChoose={() => act((ctx) => run.again({ task: id }, ctx))}
						plain
					/>
				)}
				{run === undefined || state === "working" ? null : (
					<ActionRow
						danger
						disabled={action.pending}
						label={t("remove")}
						onChoose={() => act((ctx) => run.remove({ task: id }, ctx))}
					/>
				)}
			</RowList>
		</div>
	);
}
