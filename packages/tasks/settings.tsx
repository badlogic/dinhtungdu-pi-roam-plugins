// How work is done in a project: whether the person is asked, where finished work goes, and what holds for every piece. The
// same settings stand in Pi's own Settings of the project, whatever it opens with, and behind the gear of its home.
import { Button, TextArea } from "@earendil-works/elanor-react";
import {
	ErrorLine,
	type Held,
	RowList,
	SheetFrame,
	SwitchRow,
	type ThingSettingsProps,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";
import type { TasksKind } from "./contract.ts";
import { messages } from "./messages.ts";
import type { Run } from "./pieces.tsx";
import type { Settings, Trust } from "./shapes.ts";
import styles from "./work.module.css";

/** What Entrust gives on a project's work. */
export type Entrust = NonNullable<Held<typeof TasksKind.contract, readonly []>["can"]["entrust"]>;

type Work = {
	/** What who may edit the project has; without it the values only show. */
	readonly run: Run | undefined;
	/** What an Admin of the project alone has. */
	readonly entrust: Entrust | undefined;
	readonly settings: Settings;
};

const READ = ["settings"] as const;
/** The Settings part of the project's work, for Pi's own Settings. */
export const WORK_SETTINGS = { component: WorkSettings, read: READ };

function WorkSettings({ held, readOnly }: ThingSettingsProps<typeof TasksKind, typeof READ>) {
	const { run, entrust } = held.can;
	return (
		<WorkForm
			entrust={readOnly ? undefined : entrust}
			run={readOnly ? undefined : run}
			settings={held.data.settings}
		/>
	);
}

export function SettingsSheet({ onClose, ...work }: Work & { readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	return (
		<SheetFrame onClose={onClose} title={t("settings")}>
			<WorkForm {...work} />
		</SheetFrame>
	);
}

function WorkForm({ run, entrust, settings }: Work) {
	const { t } = useMessages(messages);
	const action = useAction(run);
	/** What was written of the rules and isn't kept yet. */
	const [written, setWritten] = useState<string>();
	const rules = written ?? settings.rules;
	const set = async (change: Partial<Settings>) => {
		const done = (await action.run((ctx) => run!.set(change, ctx))).kind === "done";
		if (done && change.rules !== undefined) setWritten(undefined);
	};
	const [trust, setTrust] = useState<Trust>();
	const looking = useAction(run);
	const look = useEffectEvent(async () => {
		if (run === undefined) return;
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
		<div className={styles.form} data-tung-work-settings="">
			<RowList>
				<SwitchRow
					checked={settings.asks}
					data={{ "data-tung-asks-first": "" }}
					description={t("asksHint")}
					disabled={run === undefined}
					label={t("asks")}
					onChange={(asks) => void set({ asks })}
				/>
				<SwitchRow
					checked={settings.lands}
					description={t("landsHint")}
					disabled={run === undefined}
					label={t("lands")}
					onChange={(lands) => void set({ lands })}
				/>
				<SwitchRow
					checked={settings.archives}
					data={{ "data-tung-archives": "" }}
					description={t("archivesHint")}
					disabled={run === undefined}
					label={t("archives")}
					onChange={(archives) => void set({ archives })}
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
			</RowList>
			<div className={styles.field}>
				<span>{t("rules")}</span>
				<span className={styles.hint}>{t("rulesHint")}</span>
				<TextArea
					aria-label={t("rules")}
					data-tung-work-rules=""
					disabled={run === undefined}
					maxLength={8_000}
					onChange={(event) => setWritten(event.currentTarget.value)}
					className={styles.rules}
					rows={rowsOf(rules)}
					value={rules}
				/>
			</div>
			<ErrorLine text={action.error ?? giving.error ?? looking.error} />
			{rules === settings.rules ? null : (
				<Button
					className={styles.next}
					data-studio-ends=""
					hierarchy="primary"
					onClick={() => void set({ rules })}
					pending={action.pending}
				>
					{t("save")}
				</Button>
			)}
		</div>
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
