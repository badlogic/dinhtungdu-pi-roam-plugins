// How work is done in a project: whether the person is asked, where finished work goes, how many at once, and what holds
// for every piece.
import { Button, IconButton, TextArea } from "@earendil-works/elanor-react";
import {
	AddIcon,
	ErrorLine,
	RowList,
	SheetFrame,
	SwitchRow,
	useAction,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { AT_ONCE_MAX, type Settings } from "./contract.ts";
import { messages } from "./messages.ts";
import type { Run } from "./pieces.tsx";
import styles from "./work.module.css";

export function SettingsSheet({
	run,
	settings,
	onClose,
}: {
	readonly run: Run;
	readonly settings: Settings;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(run);
	const [rules, setRules] = useState(settings.rules);
	const { atOnce } = settings;
	const set = (change: Partial<Settings>) => void action.run((ctx) => run.set(change, ctx));
	return (
		<SheetFrame onClose={onClose} title={t("settings")}>
			<div className={styles.form} data-tung-work-settings="">
				<RowList>
					<SwitchRow
						checked={settings.asks}
						description={t("asksHint")}
						label={t("asks")}
						onChange={(asks) => set({ asks })}
					/>
					<SwitchRow
						checked={settings.lands}
						description={t("landsHint")}
						label={t("lands")}
						onChange={(lands) => set({ lands })}
					/>
					<ValueRow
						control={
							<span className={styles.stepper}>
								<IconButton
									aria-label={`${t("atOnce")} −`}
									density="compact"
									disabled={atOnce <= 1 || action.pending}
									hierarchy="secondary"
									onClick={() => set({ atOnce: atOnce - 1 })}
								>
									<Minus />
								</IconButton>
								<span data-tung-at-once="">{atOnce}</span>
								<IconButton
									aria-label={`${t("atOnce")} +`}
									density="compact"
									disabled={atOnce >= AT_ONCE_MAX || action.pending}
									hierarchy="secondary"
									onClick={() => set({ atOnce: atOnce + 1 })}
								>
									<AddIcon />
								</IconButton>
							</span>
						}
						description={t("atOnceHint")}
						label={t("atOnce")}
					/>
				</RowList>
				<div className={styles.field}>
					<span>{t("rules")}</span>
					<span className={styles.hint}>{t("rulesHint")}</span>
					<TextArea
						aria-label={t("rules")}
						data-tung-work-rules=""
						maxLength={8_000}
						onChange={(event) => setRules(event.currentTarget.value)}
						className={styles.rules}
						rows={rowsOf(rules)}
						value={rules}
					/>
				</div>
				<ErrorLine text={action.error} />
				{rules === settings.rules ? null : (
					<Button
						className={styles.next}
						hierarchy="primary"
						onClick={() => set({ rules })}
						pending={action.pending}
					>
						{t("save")}
					</Button>
				)}
			</div>
		</SheetFrame>
	);
}

/** As many as `text` takes, about: where a browser fits a field to its text itself, that is what counts. */
const rowsOf = (text: string) =>
	Math.min(
		18,
		Math.max(
			5,
			text.split("\n").reduce((rows, line) => rows + 1 + Math.floor(line.length / 64), 0),
		),
	);

/** Pi has a plus and no minus: this one is drawn as wide and as thick as that. */
function Minus() {
	return (
		<svg aria-hidden="true" fill="currentColor" viewBox="0 -960 960 960">
			<path d="M212-444v-72h536v72H212Z" />
		</svg>
	);
}
