// How work is done in a project: whether the person is asked, where finished work goes, how many at once, and what holds
// for every piece.
import { Button, IconButton, TextArea } from "@earendil-works/elanor-react";
import {
	AddIcon,
	ErrorLine,
	type Held,
	RowList,
	SheetFrame,
	SwitchRow,
	useAction,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";
import { AT_ONCE_MAX, type Settings, type TasksKind, type Trust } from "./contract.ts";
import { messages } from "./messages.ts";
import type { Run } from "./pieces.tsx";
import styles from "./work.module.css";

/** What Entrust gives on a project's work. */
export type Entrust = NonNullable<Held<typeof TasksKind.contract, readonly []>["can"]["entrust"]>;

export function SettingsSheet({
	run,
	entrust,
	settings,
	onClose,
}: {
	readonly run: Run;
	/** What an Admin of the project alone has. */
	readonly entrust: Entrust | undefined;
	readonly settings: Settings;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(run);
	const [rules, setRules] = useState(settings.rules);
	const { atOnce } = settings;
	const set = (change: Partial<Settings>) => void action.run((ctx) => run.set(change, ctx));
	const [trust, setTrust] = useState<Trust>();
	const looking = useAction(run);
	const look = useEffectEvent(async () => {
		const now = await looking.overlap((ctx) => run.trust({}, ctx));
		if (now.kind === "done") setTrust(now.value);
	});
	useEffect(() => void look(), []);
	const giving = useAction(entrust);
	const give = async (on: boolean) => {
		const now = await giving.run((ctx) => entrust!.setTrusted({ on }, ctx));
		if (now.kind === "done") setTrust(now.value);
	};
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
					<SwitchRow
						checked={settings.archives}
						data={{ "data-tung-archives": "" }}
						description={t("archivesHint")}
						label={t("archives")}
						onChange={(archives) => set({ archives })}
					/>
					{trust === undefined ? null : (
						<SwitchRow
							checked={trust.on}
							data={{ "data-tung-trusted": trust.works ? "works" : trust.on ? "rests" : "off" }}
							description={
								trust.on && !trust.works
									? t("managesRests", trust.why.join(", "))
									: entrust === undefined
										? t("managesNotYours")
										: t("managesHint")
							}
							disabled={entrust === undefined || giving.pending}
							label={t("manages")}
							onChange={(on) => void give(on)}
						/>
					)}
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
				<ErrorLine text={action.error ?? giving.error ?? looking.error} />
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
