// How work is done in a project: whether the person is asked, where finished work goes, how many at once, and what holds
// for every piece.
import { Button, TextArea } from "@earendil-works/elanor-react";
import { ErrorLine, RowList, SheetFrame, SwitchRow, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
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
				</RowList>
				<div className={styles.count}>
					<span className={styles.field}>
						<span>{t("atOnce")}</span>
						<span className={styles.where}>{t("atOnceHint")}</span>
					</span>
					<Button
						aria-label={`${t("atOnce")} −`}
						disabled={atOnce <= 1 || action.pending}
						hierarchy="secondary"
						onClick={() => set({ atOnce: atOnce - 1 })}
					>
						−
					</Button>
					<span data-tung-at-once="">{atOnce}</span>
					<Button
						aria-label={`${t("atOnce")} +`}
						disabled={atOnce >= AT_ONCE_MAX || action.pending}
						hierarchy="secondary"
						onClick={() => set({ atOnce: atOnce + 1 })}
					>
						+
					</Button>
				</div>
				<div className={styles.field}>
					<span>{t("rules")}</span>
					<span className={styles.where}>{t("rulesHint")}</span>
					<TextArea
						aria-label={t("rules")}
						data-tung-work-rules=""
						maxLength={8_000}
						onChange={(event) => setRules(event.currentTarget.value)}
						rows={5}
						value={rules}
					/>
				</div>
				<ErrorLine text={action.error} />
				{rules === settings.rules ? null : (
					<div>
						<Button hierarchy="primary" onClick={() => set({ rules })} pending={action.pending}>
							{t("save")}
						</Button>
					</div>
				)}
			</div>
		</SheetFrame>
	);
}
