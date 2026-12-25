// A run in its session. What runs by itself is quiet there: one line with the automation's name and the time, which a
// press unfolds to what it was told. A quiet automation's isn't shown at all (`hidden-turns.ts`).
import { drawnInput } from "@earendil-works/pi-roam/v1/harness";
import { ExpandMoreIcon, useMessages, useThing } from "@earendil-works/pi-roam/v1/web";
import {
	type EntryRendererProps,
	type Label,
	type ToolCard,
	TranscriptEntryLink,
	type TranscriptEntryLinkProps,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useId, useLayoutEffect, useRef, useState } from "react";
import styles from "./automations.module.css";
import { type AutomationId, AutomationKind, type Quiet, type Said } from "./contract.ts";
import { hideTurn } from "./hidden-turns.ts";
import { ClockIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { ownZone, useMoments } from "./moments.ts";

export function RunSaid(props: EntryRendererProps<Said>) {
	const { quiet } = props.entry.data;
	return quiet === undefined ? <Run {...props} /> : <QuietRun {...props} quiet={quiet} />;
}

const NOW = ["now"] as const;

/** One that isn't shown, unless it failed. */
function QuietRun({ quiet, ...props }: EntryRendererProps<Said> & { readonly quiet: Quiet }) {
	const { session, conversation } = props;
	const { t } = useMessages(messages);
	const hold = useThing(AutomationKind, session, quiet.thing as AutomationId, NOW);
	const now = hold.kind === "ready" ? hold.held.data.now : undefined;
	const failed = now?.failures.includes(quiet.id) === true;
	const after = now?.nothings[0]?.after ?? null;
	const root = useRef<HTMLDivElement>(null);
	// Before the first paint, and before the list measures itself: it is never seen, nor made room for.
	useLayoutEffect(() => (root.current === null ? undefined : hideTurn(root.current, failed)), [failed]);
	return (
		<div data-automation-quiet-run="" ref={root}>
			{after === null ? null : (
				<TranscriptEntryLink
					conversation={conversation}
					entry={after as TranscriptEntryLinkProps["entry"]}
					session={session}
				>
					{(href) => (
						<a className={styles.earlier} data-automation-earlier="" href={href}>
							{t("earlier")}
						</a>
					)}
				</TranscriptEntryLink>
			)}
			<Run {...props} failed={failed} />
		</div>
	);
}

/** The lines unfolded: they stay so while the page is open, also once their session is left and back. */
const unfolded = new Set<string>();

function Run({ entry, committed, session, failed = false }: EntryRendererProps<Said> & { readonly failed?: boolean }) {
	const { t } = useMessages(messages);
	const moments = useMoments();
	const key = committed === undefined ? undefined : `${session}:${committed.id}`;
	const [open, setOpen] = useState(key !== undefined && unfolded.has(key));
	const press = () => {
		if (key !== undefined) unfolded[open ? "delete" : "add"](key);
		setOpen(!open);
	};
	const id = useId();
	const { prompt, due, late } = entry.data;
	const sent = committed?.model?.[0]?.timestamp;
	const was = due === null ? t("saidNow") : late ? t("saidLate", moments.at(ownZone(), due)) : null;
	return (
		// Studio makes one line of several in a row; one that failed stands by itself.
		<div className={styles.run} data-automation-said={late ? "late" : ""} data-quiet-line={failed ? undefined : ""}>
			<button
				aria-controls={open ? id : undefined}
				aria-expanded={open}
				className={styles.runLine}
				data-automation-unfold=""
				onClick={press}
				type="button"
			>
				<ClockIcon />
				<span className={styles.runName}>{nameOf(entry.data, committed) ?? t("automation")}</span>
				<span className={styles.runTime}>
					{" · "}
					{sent === undefined ? t("saidWaits") : moments.brief(sent)}
					{late ? ` · ${t("late")}` : ""}
					{failed ? (
						<>
							{" · "}
							<span className={styles.runFailed}>{t("runFailed")}</span>
						</>
					) : null}
				</span>
				<ExpandMoreIcon />
			</button>
			{open ? (
				<div className={styles.runTold} id={id}>
					{was === null ? null : <p className={styles.quiet}>{was}</p>}
					<p className={styles.prompt}>{prompt}</p>
				</div>
			) : null}
		</div>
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
