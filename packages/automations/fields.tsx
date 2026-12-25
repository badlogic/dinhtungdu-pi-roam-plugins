// The fields of an automation: what it is told, when, and how often a day at most. The app's sheet draws them with a name
// and a place around them, Pi's own "+ New" in a session or a project by themselves.
import { SegmentedControl, TextArea } from "@earendil-works/elanor-react";
import { RowList, SwitchRow, useMessages, ValueRow } from "@earendil-works/pi-roam/v1/web";
import styles from "./automations.module.css";
import type { Make, State } from "./contract.ts";
import { messages } from "./messages.ts";
import { useMoments, weekdayNames } from "./moments.ts";
import { LIMIT, LIMIT_MAX } from "./rules.ts";
import { dayIn, EVERY_MAX, EVERY_MIN, isDay, nextRun, timeIn, type When } from "./when.ts";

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
	readonly quiet: boolean;
};

const NINE = "09:00";
const WORKDAYS = [1, 2, 3, 4, 5];

/** A new one's fields, or those of `state`. */
export function draftOf(state: State | undefined, now: number): Draft {
	const zone = state?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
	// The next nine o'clock: a time that has passed is no way to begin.
	const first = nextRun({ kind: "daily", time: NINE }, zone, now) ?? now;
	const empty: Draft = {
		prompt: state?.prompt ?? "",
		kind: "daily",
		date: dayIn(zone, first),
		time: NINE,
		days: WORKDAYS,
		every: "1",
		unit: "hours",
		zone,
		limit: String(state?.limit ?? LIMIT),
		quiet: state?.quiet ?? false,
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

type Planned = { readonly when: When; readonly zone: string; readonly first: number };

/** What the fields say, or what they lack; its times too, where only the words are missing. */
export function read(
	draft: Draft,
	now: number,
): { readonly input: Make; readonly first: number } | { readonly missing: Missing; readonly plan?: Planned } {
	const { zone } = draft;
	const prompt = draft.prompt.trim();
	// Only what runs many times a day shows its limit: nothing is wrong with a field no one sees.
	const limit = draft.kind === "every" ? Number(draft.limit) : Number(draft.limit) || LIMIT;
	const when = whenOf(draft);
	if (typeof when === "string") return { missing: when };
	const first = nextRun(when, zone, now);
	if (first === null) return { missing: "past" };
	if (!Number.isInteger(limit) || limit < 1 || limit > LIMIT_MAX) return { missing: "needLimit" };
	if (prompt === "") return { missing: "needPrompt", plan: { when, zone, first } };
	return { input: { prompt, when, zone, limit, quiet: draft.quiet }, first };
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
	inSession,
}: {
	readonly draft: Draft;
	readonly onChange: (draft: Draft) => void;
	readonly disabled?: boolean;
	readonly autoFocus?: boolean;
	/** It runs in a session, which can be spared what brings nothing: a new one each time is there to say it. */
	readonly inSession: boolean;
}) {
	const { t, locale } = useMessages(messages);
	const { kind, days, unit, zone } = draft;
	const set = (change: Partial<Draft>) => onChange({ ...draft, ...change });
	const when = whenOf(draft);
	const runs = typeof when === "string" ? 0 : runsADay(when);
	const limit = Number(draft.limit);
	return (
		<>
			<TextArea
				aria-label={t("prompt")}
				autoFocus={autoFocus}
				className={styles.told}
				data-automation-prompt=""
				disabled={disabled}
				maxLength={20_000}
				onChange={(event) => set({ prompt: event.currentTarget.value })}
				placeholder={t("promptHint")}
				rows={rowsOf(draft.prompt)}
				value={draft.prompt}
			/>
			<div className={styles.group}>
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
										set({
											days: on ? days.filter((one) => one !== day) : [...days, day].sort((a, b) => a - b),
										})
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
												{t(one, Number(draft.every))}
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
					{kind !== "every" ? null : (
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
							description={runs > limit && limit > 0 ? t("tooMany", runs, limit) : undefined}
							label={t("limit")}
						/>
					)}
					{inSession ? (
						<SwitchRow
							checked={draft.quiet}
							data={{ "data-automation-quiet": "" }}
							description={t("quietWhy")}
							disabled={disabled}
							label={t("quiet")}
							onChange={(quiet) => set({ quiet })}
						/>
					) : null}
				</RowList>
			</div>
		</>
	);
}

/** What the fields come to, in a sentence; or what is still wrong with them. */
export function Plan({
	draft,
	asks = false,
}: {
	readonly draft: Draft;
	/** Says also that the words are missing, where there were some. */
	readonly asks?: boolean;
}) {
	const { t } = useMessages(messages);
	const moments = useMoments();
	const said = read(draft, Date.now());
	const plan = "input" in said ? { ...said.input, first: said.first } : asks ? undefined : said.plan;
	return (
		<p className={styles.plan} data-automation-first={plan === undefined ? "" : timeIn(draft.zone, plan.first)}>
			{plan !== undefined
				? moments.plan(plan.when, draft.zone, plan.first)
				: "missing" in said
					? t(said.missing)
					: null}
		</p>
	);
}

/** As many as `text` takes, about: where a browser fits a field to its text itself, that is what counts. */
const rowsOf = (text: string) =>
	Math.min(
		10,
		Math.max(
			3,
			text.split("\n").reduce((rows, line) => rows + 1 + Math.floor(line.length / 64), 0),
		),
	);
