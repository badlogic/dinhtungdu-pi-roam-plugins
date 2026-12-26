// One automation in the list: its name, when it runs next and how the last run went, and at the end what it keeps to.
// A press opens what came of it, its session; all else is behind "…".
import { IconButton } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { type Held, MoreHorizIcon, RowSheet, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import { useRef, useState } from "react";
import { About, type Asks, useAsked } from "./about.tsx";
import styles from "./automations.module.css";
import type { AutomationKind } from "./contract.ts";
import { ClockIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { useMoments } from "./moments.ts";
import { sessionIn, standing, useNext } from "./states.ts";

export const ROW_READ = ["now"] as const;
export type HeldAutomation = Held<typeof AutomationKind.contract, typeof ROW_READ>;

export function Row({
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
	const next = useNext();
	const links = useLinks();
	const [open, setOpen] = useState(false);
	/** What its sheet asked for: it opens once that has gone, never over it. */
	const asks = useRef<Asks>(undefined);
	const { ask, asked } = useAsked({ held, name, place, thing });
	const state = held.data.now;
	const { running, last } = state;
	const stands = standing(state);
	const session = sessionIn(state);
	// That the last run went well is said only where no other comes.
	const ended = running === null && last !== null && (last.how !== "done" || stands === "over") ? last : undefined;
	const says = stands === "over" && last !== null ? "" : next(state, now);
	const words = (
		<>
			<span className={styles.name}>{name}</span>
			<span className={styles.line}>
				{running === null ? null : <WorkingMark working />}
				<span className={styles.said}>
					<span data-automation-next="">{says}</span>
					{ended === undefined ? null : (
						<>
							{says === "" ? "" : " · "}
							<span className={ended.how === "failed" ? styles.failed : undefined}>
								{t(ended.how, moments.ago(ended.at, now))}
							</span>
						</>
					)}
				</span>
			</span>
		</>
	);
	return (
		<li
			className={styles.row}
			data-automation={thing}
			data-automation-last={running === null ? (last?.how ?? "") : ""}
			data-automation-stands={stands}
		>
			{session === null ? (
				<button className={styles.words} data-automation-open="" onClick={() => setOpen(true)} type="button">
					{words}
				</button>
			) : (
				<a
					className={styles.words}
					data-automation-open=""
					data-automation-session={session}
					href={links.href({ kind: "workspace", workspace: session }, { kind: "app", app: CodingApp })}
				>
					{words}
				</a>
			)}
			<span className={styles.end}>
				<span className={styles.when}>{moments.when(state.when)}</span>
				<IconButton
					aria-label={t("options", name)}
					className={styles.more}
					data-automation-more=""
					hierarchy="tertiary"
					onClick={() => setOpen(true)}
				>
					<MoreHorizIcon />
				</IconButton>
			</span>
			{open ? (
				<RowSheet
					data={{ "data-automation-sheet": thing }}
					Icon={ClockIcon}
					line={next(state, now)}
					onClose={() => {
						setOpen(false);
						if (asks.current !== undefined) ask(asks.current);
						asks.current = undefined;
					}}
					title={name}
				>
					{({ close }) => (
						<About
							ask={(what) => {
								asks.current = what;
								close();
							}}
							held={held}
							name={name}
							onDone={close}
							place={place}
							thing={thing}
						/>
					)}
				</RowSheet>
			) : null}
			{asked}
		</li>
	);
}
