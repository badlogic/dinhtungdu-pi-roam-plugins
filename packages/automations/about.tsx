// All there is to one automation and all that can be done about it: when and where it runs, how the last run went, what
// it says, one button for the next step and the rest as rows. In its sheet, and by itself where it is opened alone.
import { Button } from "@earendil-works/elanor-react";
import type { Context, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ActionRow,
	ConfirmSheet,
	DeleteIcon,
	EditIcon,
	ErrorLine,
	OpenInNewIcon,
	RowList,
	useAction,
	useLinks,
	useMessages,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import styles from "./automations.module.css";
import { ChangeSheet } from "./form.tsx";
import { PauseIcon, PlayIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { ownZone, useMoments } from "./moments.ts";
import { Nothings } from "./nothings.tsx";
import type { HeldAutomation } from "./row.tsx";
import { sessionIn, standing } from "./states.ts";

const INFO = ["info"] as const;

type One = {
	readonly thing: string;
	readonly name: string;
	readonly place: WorkspaceId;
	readonly held: HeldAutomation;
};
/** What is asked about one in a sheet of its own. */
export type Asks = "change" | "remove";

export function About({
	thing,
	place,
	held,
	ask,
	onDone,
}: One & {
	readonly ask: (what: Asks) => void;
	/** Once something was done about it: its sheet closes. */
	readonly onDone?: () => void;
}) {
	const { t } = useMessages(messages);
	const moments = useMoments();
	const links = useLinks();
	const state = held.data.now;
	const { steer } = held.can;
	const action = useAction(steer);
	const where = useWorkspace(place, INFO);
	const info = where.kind === "ready" ? where.held.data.info : undefined;
	const { last, running } = state;
	const its = sessionIn(state);
	// By itself in the very session it runs in, there is nothing to open.
	const session = onDone === undefined && its === place ? null : its;
	const stands = standing(state);
	const act = async (does: (ctx: Context) => Promise<unknown>) => {
		if ((await action.run(does)).kind === "done") onDone?.();
	};
	const open = () => {
		if (session !== null) links.open({ kind: "workspace", workspace: session }, { kind: "app", app: CodingApp });
	};
	const run = () => void act(async (ctx) => steer?.run({}, ctx));
	const turn = () => void act(async (ctx) => steer?.turn({ on: !state.on }, ctx));
	const next =
		session !== null && (steer === undefined || stands === "running")
			? "openSession"
			: stands === "paused"
				? "resume"
				: "runNow";
	return (
		<div className={styles.about} data-automation-about={thing}>
			<div className={styles.facts}>
				<p>
					{moments.when(state.when)}
					{state.when.kind === "every" ? "" : moments.zoneOf(state.zone)}
					{info === undefined
						? null
						: ` · ${t(info.kind === SessionWorkspace.name ? "sameIn" : "freshIn", info.name)}`}
					{state.quiet ? ` · ${t("isQuiet")}` : null}
				</p>
				{last === null || running !== null ? null : (
					<p>
						{t("lastRun", last.how, moments.at(ownZone(), last.at), last.late)}
						{last.why === "" ? null : (
							<span className={styles.why} data-automation-why="">
								{last.why}
							</span>
						)}
					</p>
				)}
			</div>
			<p className={styles.prompt}>{state.prompt}</p>
			<Nothings runs={state.nothings} />
			<ErrorLine text={action.error} />
			{next !== "openSession" && steer === undefined ? null : (
				<Button
					className={styles.save}
					data-automation-main={next}
					data-studio-ends=""
					disabled={next === "runNow" && running !== null}
					hierarchy="primary"
					onClick={next === "openSession" ? open : next === "resume" ? turn : run}
					pending={action.pending}
				>
					{t(next)}
				</Button>
			)}
			<RowList>
				{session === null || next === "openSession" ? null : (
					<ActionRow
						data={{ "data-automation-session": session }}
						Icon={OpenInNewIcon}
						label={t("openSession")}
						onChoose={open}
						plain
					/>
				)}
				{steer === undefined ? null : (
					<>
						<ActionRow
							data={{ "data-automation-change": "" }}
							Icon={EditIcon}
							label={t("edit")}
							onChoose={() => ask("change")}
							plain
						/>
						{stands === "paused" ? (
							<ActionRow
								data={{ "data-automation-run": "" }}
								disabled={action.pending}
								Icon={PlayIcon}
								label={t("runNow")}
								onChoose={run}
								plain
							/>
						) : stands === "over" || !state.on ? null : (
							<ActionRow
								data={{ "data-automation-turn": "off" }}
								disabled={action.pending}
								Icon={PauseIcon}
								label={t("pause")}
								onChoose={turn}
								plain
							/>
						)}
						<ActionRow
							danger
							data={{ "data-automation-remove": "" }}
							disabled={action.pending}
							Icon={DeleteIcon}
							label={t("remove")}
							onChoose={() => ask("remove")}
						/>
					</>
				)}
			</RowList>
		</div>
	);
}

/** The sheets of what is asked, and what opens one: once another has gone, never over it. */
export function useAsked({ thing, name, place, held }: One): {
	readonly ask: (what: Asks) => void;
	readonly asked: ReactNode;
} {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const [removes, setRemoves] = useState(false);
	const ask = (what: Asks) => (what === "change" ? sheet.open(what) : setRemoves(true));
	const { steer } = held.can;
	if (steer === undefined) return { ask, asked: null };
	const change = sheet.isOpen("change") ? (
		<ChangeSheet
			name={name}
			onClose={() => sheet.close()}
			place={place}
			state={held.data.now}
			steer={steer}
			thing={thing}
		/>
	) : null;
	const remove = removes ? (
		<ConfirmSheet
			act={t("remove")}
			data={{ "data-automation-confirm": "" }}
			onClose={() => setRemoves(false)}
			onConfirm={async (ctx) => {
				await steer.remove({}, ctx);
			}}
			text={t("removeWhy")}
			title={t("removeAsk", name)}
		/>
	) : null;
	return { ask, asked: change ?? remove };
}
