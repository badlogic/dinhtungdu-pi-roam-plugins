// A run in its session. What runs by itself is quiet there: one line with the automation's name and the time, which a
// press unfolds to what it was told. A quiet automation's says more to Studio, which then shows nothing of it but what it
// brings (`data-quiet-…`: its README, "For other plugins").
import { drawnInput } from "@earendil-works/pi-roam/v1/harness";
import { useMessages, useThing } from "@earendil-works/pi-roam/v1/web";
import {
	type EntryRendererProps,
	type Label,
	type ToolCard,
	TranscriptEntryLink,
	type TranscriptEntryLinkProps,
} from "@earendil-works/pi-roam/v1/web/transcript";
import styles from "./automations.module.css";
import { type AutomationId, AutomationKind, type Failed, type Quiet, type Said } from "./contract.ts";
import { ClockIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { ownZone, useMoments } from "./moments.ts";
import { QuietLine } from "./quiet-line.tsx";

export function RunSaid(props: EntryRendererProps<Said>) {
	const { quiet } = props.entry.data;
	return quiet === undefined ? <Run {...props} /> : <QuietRun {...props} quiet={quiet} />;
}

const NOW = ["now"] as const;

/** One that is seen by what it brings alone. One that failed has a line of its own, but for those of before. */
function QuietRun({ quiet, ...props }: EntryRendererProps<Said> & { readonly quiet: Quiet }) {
	const { session, conversation } = props;
	const { t } = useMessages(messages);
	const hold = useThing(AutomationKind, session, quiet.thing as AutomationId, NOW);
	const now = hold.kind === "ready" ? hold.held.data.now : undefined;
	const failed = quiet.told !== true && now?.failures.includes(quiet.id) === true;
	const after = now?.nothings[0]?.after ?? null;
	return (
		<div data-automation-quiet-run="" data-quiet-turn="always">
			{after === null ? null : (
				<TranscriptEntryLink
					conversation={conversation}
					entry={after as TranscriptEntryLinkProps["entry"]}
					session={session}
				>
					{(href) => (
						<a className={styles.earlier} data-automation-earlier="" data-quiet-earlier="" hidden href={href}>
							{t("earlier")}
						</a>
					)}
				</TranscriptEntryLink>
			)}
			<Run {...props} failed={failed} />
		</div>
	);
}

function Run({ entry, committed, session, failed = false }: EntryRendererProps<Said> & { readonly failed?: boolean }) {
	const { t } = useMessages(messages);
	return (
		<Line
			failed={failed}
			id={committed === undefined ? undefined : `${session}:${committed.id}`}
			name={nameOf(entry.data, committed) ?? t("automation")}
			run={entry.data}
			sent={committed?.model?.[0]?.timestamp}
		/>
	);
}

/** A quiet run that failed: the one line there is of it. */
export function RunFailed({ entry, committed, session }: EntryRendererProps<Failed>) {
	const { name, at, why } = entry.data;
	const id = committed === undefined ? undefined : `${session}:${committed.id}`;
	return <Line failed id={id} name={name} run={entry.data} sent={at} why={why} />;
}

function Line({
	name,
	run: { prompt, due, late },
	sent,
	id,
	failed,
	why = "",
}: {
	readonly name: string;
	readonly run: Pick<Said, "prompt" | "due" | "late">;
	readonly sent: number | undefined;
	readonly id: string | undefined;
	readonly failed: boolean;
	readonly why?: string;
}) {
	const { t } = useMessages(messages);
	const moments = useMoments();
	const was = due === null ? t("saidNow") : late ? t("saidLate", moments.at(ownZone(), due)) : null;
	return (
		<QuietLine
			after={
				<>
					{sent === undefined ? t("saidWaits") : moments.brief(sent)}
					{late ? ` · ${t("late")}` : ""}
					{failed ? (
						<>
							{" · "}
							<span className={styles.runFailed}>{t("runFailed")}</span>
						</>
					) : null}
				</>
			}
			icon={<ClockIcon />}
			id={id}
			mark={{ "data-automation-said": late ? "late" : "", "data-quiet-keeps": failed ? "" : undefined }}
			words={name}
		>
			{was === null ? null : <p className={styles.quiet}>{was}</p>}
			{why === "" ? null : <p className={styles.quiet}>{why}</p>}
			<p className={styles.prompt}>{prompt}</p>
		</QuietLine>
	);
}

/** Runs of before their name was kept with them have it as who sent them. */
function nameOf({ name }: Said, committed: EntryRendererProps<Said>["committed"]): string | undefined {
	if (name !== undefined) return name;
	const author = drawnInput(committed)?.author;
	return author?.kind === "plugin" ? author.name : undefined;
}

const NOTHING: Label = { kind: "tool", verb: messages.message("nothingNew") };

/** The end of a quiet run, among its steps. */
export const nothingNewCard: ToolCard = {
	describe: () => NOTHING,
	summary: (count) => ({ message: messages.message("nothingNew"), count }),
};
