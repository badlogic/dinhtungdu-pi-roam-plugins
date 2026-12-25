// Notifications among the person's own preferences: this browser's switch, and how they are told on all of theirs.
import { ErrorLine, SwitchRow, useAction, useMe, useMessages, ValueRow } from "@earendil-works/pi-roam/v1/web";
import { type PreferenceControlProps, usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useState } from "react";
import { able, isBlocked } from "./browser.ts";
import { Choices } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./notify.module.css";
import { AddSteps } from "./steps.tsx";
import { useDevice, useTurning } from "./turned.ts";

export function NotifyRows({ label }: PreferenceControlProps) {
	const { t } = useMessages(messages);
	const held = useDevice();
	const me = useMe();
	const turning = useTurning(held);
	const [choices, setChoices] = usePreference(Choices);
	const saving = useAction();
	const [steps, setSteps] = useState(false);
	const can = able();
	const on = held?.data.on === true && can === "yes" && !isBlocked();
	const set = (change: Partial<Choices>) => void saving.overlap((ctx) => setChoices({ ...choices, ...change }, ctx));
	const turn = (to: boolean) => {
		if (!to) void turning.turnOff();
		else if (me?.kind === "person") void turning.turnOn(me.person);
	};
	const { quiet } = choices;
	const time = (at: "from" | "to") => (
		<input
			aria-label={t(at)}
			className={styles.time}
			data-notify-time={at}
			onChange={({ target }) => {
				if (target.value !== "") set({ quiet: { ...quiet, [at]: target.value.slice(0, 5) } });
			}}
			type="time"
			value={quiet[at]}
		/>
	);
	return (
		<>
			{can === "add" ? (
				<ValueRow
					data={{ "data-notify-device": "" }}
					description={t("deviceAdd")}
					label={label}
					onChoose={() => setSteps(true)}
				/>
			) : (
				<SwitchRow
					checked={on}
					data={{ "data-notify-device": "" }}
					description={t(can === "no" ? "deviceNone" : isBlocked() ? "deviceDenied" : "deviceHint")}
					disabled={can === "no" || held === undefined || turning.pending || (isBlocked() && !on)}
					label={label}
					onChange={turn}
				/>
			)}
			{turning.error === undefined ? null : (
				<li className={styles.failure}>
					<ErrorLine text={turning.error} />
				</li>
			)}
			<SwitchRow
				checked={choices.done}
				data={{ "data-notify-done": "" }}
				description={t("doneHint")}
				label={t("done")}
				onChange={(done) => set({ done })}
			/>
			<SwitchRow
				checked={choices.words}
				data={{ "data-notify-words": "" }}
				description={t("wordsHint")}
				label={t("words")}
				onChange={(words) => set({ words })}
			/>
			<SwitchRow
				checked={quiet.on}
				data={{ "data-notify-quiet": "" }}
				description={t("quietHint")}
				label={t("quiet")}
				onChange={(is) => set({ quiet: { ...quiet, on: is } })}
			/>
			{quiet.on ? (
				<>
					<ValueRow control={time("from")} label={t("from")} />
					<ValueRow control={time("to")} label={t("to")} />
				</>
			) : null}
			{saving.error === undefined ? null : (
				<li className={styles.failure}>
					<ErrorLine text={saving.error} />
				</li>
			)}
			{steps ? <AddSteps onClose={() => setSteps(false)} /> : null}
		</>
	);
}
