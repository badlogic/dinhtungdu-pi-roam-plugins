// The fields of an automation: what it is told, when, and how often a day at most. The app's sheet draws them with a name
// and a place around them, Pi's own "+ New" in a session or a project by themselves.
import { SegmentedControl, TextArea } from "@earendil-works/elanor-react";
import { RowList, useMessages, ValueRow } from "@earendil-works/pi-roam/v1/web";
import styles from "./automations.module.css";
import type { Make, State } from "./contract.ts";
import { messages } from "./messages.ts";
import { useMoments, weekdayNames } from "./moments.ts";
import { LIMIT, LIMIT_MAX } from "./rules.ts";
import { dayIn, EVERY_MAX, EVERY_MIN, isDay, MINUTE, nextRun, timeIn, type When } from "./when.ts";

/** What stands in the fields, as typed. */
export type Draft = {
	readonly prompt: string;
	readonly kind: When["kind"];
	readonly date: string;
	readonly time: string;
	readonly days: readonly number[];
	readonly every: string;
	readonly unit: "minutes" | "hours";
	readonly zone: string;
	readonly limit: string;
};

const WORKDAYS = [1, 2, 3, 4, 5];

/** A new one's fields, or those of `state`. */
export function draftOf(state: State | undefined, now: number): Draft {
	const zone = state?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
	const soon = now + 60 * MINUTE;
	const empty: Draft = {
		prompt: state?.prompt ?? "",
		kind: "daily",
		date: dayIn(zone, soon),
		time: "09:00",
		days: WORKDAYS,
		every: "1",
		unit: "hours",
		zone,
		limit: String(state?.limit ?? LIMIT),
	};
	if (state === undefined) return empty;
	const { when } = state;
	if (when.kind !== "every") return { ...empty, ...when };
	const hours = when.minutes % 60 === 0;
	return {
		...empty,
		kind: "every",
		every: String(hours ? when.minutes / 60 : when.minutes),
		unit: hours ? "hours" : "minutes",
	};
}

type Missing = "needPrompt" | "needTime" | "needDays" | "needEvery" | "needLimit" | "past";

/** What the fields say, or what they lack. */
export function read(
	draft: Draft,
	now: number,
): { readonly input: Make; readonly first: number } | { readonly missing: Missing } {
	const { zone } = draft;
	const prompt = draft.prompt.trim();
	const limit = Number(draft.limit);
	const when = whenOf(draft);
	if (typeof when === "string") return { missing: when };
	const first = nextRun(when, zone, now);
	if (first === null) return { missing: "past" };
	if (prompt === "") return { missing: "needPrompt" };
	if (!Number.isInteger(limit) || limit < 1 || limit > LIMIT_MAX) return { missing: "needLimit" };
	return { input: { prompt, when, zone, limit }, first };
}

function whenOf({ kind, date, time, days, every, unit }: Draft): When | Missing {
	if (kind === "every") {
		const minutes = Number(every) * (unit === "hours" ? 60 : 1);
		return Number.isInteger(minutes) && minutes >= EVERY_MIN && minutes <= EVERY_MAX
			? { kind, minutes }
			: "needEvery";
	}
	if (time === "") return "needTime";
	if (kind === "daily") return { kind, time };
	if (kind === "weekly") return days.length === 0 ? "needDays" : { kind, days: [...days], time };
	return date !== "" && isDay(date) ? { kind, date, time } : "needTime";
}

const runsADay = (when: When) => (when.kind === "every" ? Math.floor(1_440 / when.minutes) : 1);

const KINDS = [
	["daily", "kindDaily"],
	["weekly", "kindWeekly"],
	["every", "kindEvery"],
	["once", "kindOnce"],
] as const;

export function Fields({
	draft,
	onChange,
	disabled = false,
	autoFocus = false,
}: {
	readonly draft: Draft;
	readonly onChange: (draft: Draft) => void;
	readonly disabled?: boolean;
	readonly autoFocus?: boolean;
}) {
	const { t, locale } = useMessages(messages);
	const moments = useMoments();
	const { kind, days, unit, zone } = draft;
	const set = (change: Partial<Draft>) => onChange({ ...draft, ...change });
	const said = read(draft, Date.now());
	const runs = "input" in said ? runsADay(said.input.when) : 0;
	return (
		<>
			<TextArea
				aria-label={t("prompt")}
				autoFocus={autoFocus}
				data-automation-prompt=""
				disabled={disabled}
				maxLength={20_000}
				onChange={(event) => set({ prompt: event.currentTarget.value })}
				placeholder={t("promptHint")}
				rows={4}
				value={draft.prompt}
			/>
			<SegmentedControl.Root
				aria-label={t("when")}
				className={styles.kinds}
				disabled={disabled}
				onValueChange={([next]) => next !== undefined && set({ kind: next })}
				value={[kind]}
			>
				{KINDS.map(([value, label]) => (
					<SegmentedControl.Item data-automation-kind={value} key={value} value={value}>
						{t(label)}
					</SegmentedControl.Item>
				))}
			</SegmentedControl.Root>
			{kind === "weekly" ? (
				<div className={styles.days}>
					{weekdayNames(locale).map(([short, long], at) => {
						const day = at + 1;
						const on = days.includes(day);
						return (
							<button
								aria-label={long}
								aria-pressed={on}
								className={styles.day}
								data-automation-day={day}
								disabled={disabled}
								key={long}
								onClick={() =>
									set({ days: on ? days.filter((one) => one !== day) : [...days, day].sort((a, b) => a - b) })
								}
								type="button"
							>
								{short}
							</button>
						);
					})}
				</div>
			) : null}
			<RowList>
				{kind === "once" ? (
					<ValueRow
						control={
							<input
								aria-label={t("date")}
								className={styles.input}
								data-automation-date=""
								disabled={disabled}
								min={dayIn(zone, Date.now())}
								onChange={(event) => set({ date: event.currentTarget.value })}
								type="date"
								value={draft.date}
							/>
						}
						label={t("date")}
					/>
				) : null}
				{kind === "every" ? (
					<ValueRow
						control={
							<span className={styles.every}>
								<input
									aria-label={t("each")}
									className={styles.input}
									data-automation-every=""
									disabled={disabled}
									inputMode="numeric"
									onChange={(event) => set({ every: event.currentTarget.value })}
									size={4}
									value={draft.every}
								/>
								<SegmentedControl.Root
									aria-label={t("unit")}
									density="compact"
									disabled={disabled}
									onValueChange={([next]) => next !== undefined && set({ unit: next })}
									value={[unit]}
								>
									{(["minutes", "hours"] as const).map((one) => (
										<SegmentedControl.Item data-automation-unit={one} key={one} value={one}>
											{t(one)}
										</SegmentedControl.Item>
									))}
								</SegmentedControl.Root>
							</span>
						}
						label={t("each")}
					/>
				) : (
					<ValueRow
						control={
							<input
								aria-label={t("time")}
								className={styles.input}
								data-automation-time=""
								disabled={disabled}
								onChange={(event) => set({ time: event.currentTarget.value })}
								type="time"
								value={draft.time}
							/>
						}
						label={t("time")}
					/>
				)}
				<ValueRow
					control={
						<input
							aria-label={t("limit")}
							className={styles.input}
							data-automation-limit=""
							disabled={disabled}
							inputMode="numeric"
							onChange={(event) => set({ limit: event.currentTarget.value })}
							size={4}
							value={draft.limit}
						/>
					}
					label={t("limit")}
				/>
			</RowList>
			<span className={styles.note} data-automation-first={"first" in said ? timeIn(zone, said.first) : ""}>
				{"first" in said
					? `${t("firstRun", moments.at(zone, said.first))}${moments.zoneOf(zone)}`
					: t(said.missing)}
				{"input" in said && runs > (said.input.limit ?? LIMIT)
					? `. ${t("tooMany", runs, said.input.limit ?? LIMIT)}`
					: null}
			</span>
		</>
	);
}
