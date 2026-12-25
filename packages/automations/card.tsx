// One automation as a row: what it is, when and where it runs, when next and how the last run went, and what can be done
// about it. A press on its name changes it.
import { Button, IconButton } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ConfirmPopover,
	DeleteIcon,
	ErrorLine,
	type Held,
	useAction,
	useLinks,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import styles from "./automations.module.css";
import type { AutomationKind, State } from "./contract.ts";
import { ChangeSheet } from "./form.tsx";
import { messages } from "./messages.ts";
import { useMoments } from "./moments.ts";
import { runsToday } from "./rules.ts";

export const CARD_READ = ["now"] as const;
export type HeldAutomation = Held<typeof AutomationKind.contract, typeof CARD_READ>;
const INFO = ["info"] as const;

export function Card({
	thing,
	name,
	place,
	held,
	now,
}: {
	readonly thing: string;
	readonly name: string;
	/** The project or the session it lives in. */
	readonly place: WorkspaceId;
	readonly held: HeldAutomation;
	readonly now: number;
}) {
	const { t } = useMessages(messages);
	const moments = useMoments();
	const state = held.data.now;
	const { steer } = held.can;
	const action = useAction(steer);
	const [changing, setChanging] = useState(false);
	const where = useWorkspace(place, INFO);
	const info = where.kind === "ready" ? where.held.data.info : undefined;
	const stands = standing(state);
	return (
		<li className={styles.card} data-automation={thing} data-automation-stands={stands}>
			<div className={styles.words}>
				{steer === undefined ? (
					<strong className={styles.name}>{name}</strong>
				) : (
					<button
						aria-label={t("edit", name)}
						className={styles.name}
						data-automation-change=""
						onClick={() => setChanging(true)}
						type="button"
					>
						{name}
					</button>
				)}
				<span className={styles.line}>
					{moments.when(state.when)}
					{state.when.kind === "every" ? "" : moments.zoneOf(state.zone)}
					{info === undefined
						? null
						: ` · ${t(info.kind === SessionWorkspace.name ? "sameIn" : "freshIn", info.name)}`}
				</span>
				<Standing now={now} state={state} />
			</div>
			{steer === undefined ? null : (
				<div className={styles.acts}>
					<Button
						data-automation-run=""
						disabled={state.running !== null}
						hierarchy="secondary"
						onClick={() => void action.run((ctx) => steer.run({}, ctx))}
						pending={action.pending}
					>
						{t("runNow")}
					</Button>
					{stands === "over" ? null : (
						<Button
							data-automation-turn={state.on ? "off" : "on"}
							disabled={action.pending}
							hierarchy="tertiary"
							onClick={() => void action.run((ctx) => steer.turn({ on: !state.on }, ctx))}
						>
							{t(state.on ? "pause" : "resume")}
						</Button>
					)}
					<ConfirmPopover
						act={t("remove")}
						data={{ "data-automation-confirm": "" }}
						onConfirm={async (ctx) => {
							await steer.remove({}, ctx);
						}}
						text={t("removeWhy")}
						title={t("removeAsk", name)}
						trigger={
							<IconButton aria-label={t("removeOne", name)} data-automation-remove="" hierarchy="tertiary">
								<DeleteIcon />
							</IconButton>
						}
					/>
				</div>
			)}
			<ErrorLine text={action.error} />
			{changing && steer !== undefined ? (
				<ChangeSheet
					name={name}
					onClose={() => setChanging(false)}
					place={place}
					state={state}
					steer={steer}
					thing={thing}
				/>
			) : null}
		</li>
	);
}

type Stands = "running" | "waiting" | "paused" | "over";
const standing = ({ running, on, due }: State): Stands =>
	running !== null ? "running" : !on ? "paused" : due === null ? "over" : "waiting";

/** When it runs next, and how the last run went, with the way to its session. */
function Standing({ state, now }: { readonly state: State; readonly now: number }) {
	const { t } = useMessages(messages);
	const moments = useMoments();
	const links = useLinks();
	const { running, last, due, zone, limit } = state;
	const session = running === null ? last?.session : running.session;
	const stands = standing(state);
	const next =
		stands === "running"
			? t(running?.session === null ? "starting" : "working")
			: stands === "paused"
				? t("paused")
				: due === null
					? t("over")
					: due <= now
						? t("soon")
						: t("next", moments.at(zone, due));
	const late = running === null ? last?.late : running.late;
	const words = (
		<>
			{running !== null || last === null ? null : <span>{t(last.how, moments.at(zone, last.at))}</span>}
			{late === true ? <span className={styles.late}>{t("late")}</span> : null}
		</>
	);
	return (
		<>
			<span className={styles.line} data-automation-next="">
				<span className={styles.dot} data-stands={stands} />
				{next}
				{running === null && runsToday(state, now) >= limit ? ` · ${t("limited", limit)}` : null}
			</span>
			<span
				className={`${styles.line} ${styles.last}`}
				data-automation-last={running === null ? (last?.how ?? "") : ""}
			>
				{running === null && last === null ? t("never") : words}
				{session === null || session === undefined ? null : (
					<a
						className={styles.link}
						data-automation-session={session}
						href={links.href({ kind: "workspace", workspace: session }, { kind: "app", app: CodingApp })}
					>
						{t("openSession")}
					</a>
				)}
			</span>
			{running === null && last !== null && last.why !== "" ? (
				<span className={styles.why} data-automation-why="">
					{last.why}
				</span>
			) : null}
		</>
	);
}
