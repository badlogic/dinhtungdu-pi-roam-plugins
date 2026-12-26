// Before there is a tour: what one would be of, the press that has it made, and the same place while it is being made,
// so that nothing moves in between.
import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, RowNote, useMessages, WarningIcon } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Problem } from "./contract.ts";
import { Counts } from "./counts.tsx";
import { messages } from "./messages.ts";
import type { Change } from "./read.ts";
import styles from "./tour.module.css";

/** The press that has one made, for whoever may. */
export type Press = {
	readonly make: (() => Promise<void>) | undefined;
	readonly pending: boolean;
	readonly error: string | undefined;
};

/** No tour yet, or one on its way. */
export function Offer({
	change,
	press,
	problem,
	making,
}: {
	readonly change: Change;
	readonly press: Press;
	readonly problem: Problem | null;
	readonly making: boolean;
}) {
	const { t } = useMessages(messages);
	const may = press.make !== undefined;
	return (
		<Empty state={making ? "making" : "none"}>
			<p>{t(may || making ? "offer" : "noTour")}</p>
			<Size change={change} />
			<Cut change={change} />
			{making ? null : (
				<>
					<Why problem={problem} />
					<ErrorLine text={press.error} />
				</>
			)}
			{may || making ? (
				<>
					<Button
						className={styles.make}
						data-tung-tour-make=""
						onClick={() => void press.make?.()}
						pending={making || press.pending}
					>
						{t(making ? "making" : "make")}
					</Button>
					<p aria-live="polite" className={styles.hint}>
						{making ? t("makingText") : ""}
					</p>
				</>
			) : null}
		</Empty>
	);
}

/** One line, and what there is to press, in the middle of the pane. */
export function Empty({ state, children }: { readonly state: string; readonly children: ReactNode }) {
	return (
		<div className={styles.pane} data-tung-tour={state}>
			<div className={styles.empty}>{children}</div>
		</div>
	);
}

/** How much there is to look at. */
function Size({ change }: { readonly change: Change }) {
	const { t } = useMessages(messages);
	const { entries, base } = change;
	const sum = (of: (entry: Change["entries"][number]) => number) => entries.reduce((all, entry) => all + of(entry), 0);
	const count = sum((entry) => entry.count);
	return (
		<p className={styles.size} data-tung-tour-size={count}>
			{base === "" ? t("changed", count) : t("against", count, base)}
			<Counts additions={sum((entry) => entry.additions)} deletions={sum((entry) => entry.deletions)} />
		</p>
	);
}

/** That Pi knows only a part of it. */
export function Cut({ change }: { readonly change: Change }) {
	const { t } = useMessages(messages);
	return change.cut ? <RowNote>{t("cut")}</RowNote> : null;
}

/** Why none came of the last try. */
export function Why({ problem }: { readonly problem: Problem | null }) {
	const { t } = useMessages(messages);
	if (problem === null) return null;
	const { kind, why } = problem;
	return (
		<div className={styles.why} data-tung-tour-problem={kind}>
			<RowNote Icon={WarningIcon}>
				{kind === "failed"
					? t("problemFailed", why)
					: t(
							({ noChange: "problemNoChange", noModel: "problemNoModel", noSteps: "problemNoSteps" } as const)[
								kind
							],
						)}
			</RowNote>
		</div>
	);
}
