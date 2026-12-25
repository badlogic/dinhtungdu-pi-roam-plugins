// The tour's pane: how the change of the session's folder stands, the press that has a tour made of it, the tour's
// steps at a glance, and one step at a time (`step.tsx`).
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey, Location } from "@earendil-works/pi-roam/v1/harness";
import { Vcs } from "@earendil-works/pi-roam/v1/vcs";
import {
	ErrorLine,
	NotAvailable,
	RowNote,
	StepsIcon,
	useAction,
	useHeld,
	useMessages,
	useWarmCodeColors,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { useConversationLocation, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useAsked } from "./asked.ts";
import { MAKING_MAX, type Problem, type Step, type Tour, TourHere } from "./contract.ts";
import { Counts } from "./counts.tsx";
import { messages } from "./messages.ts";
import { type Change, changeAt } from "./read.ts";
import { arranged } from "./rules.ts";
import { StepView } from "./step.tsx";
import styles from "./tour.module.css";

type Route = SidePartProps<number | undefined>["route"];

export function TourPane({ session, conversation, route }: SidePartProps<number | undefined>) {
	const { t } = useMessages(messages);
	const where = useConversationLocation(session, conversation);
	switch (where.kind) {
		case "loading":
			return <RowNote>{t("loading")}</RowNote>;
		case "unavailable":
			return <NotAvailable />;
		case "failed":
			return <ErrorLine text={where.error} />;
		case "ready":
			if (where.chosen === null) return <RowNote>{t("nowhere")}</RowNote>;
			return (
				<TourOf
					conversation={where.key}
					key={`${where.key}\n${where.chosen.machine}\n${where.chosen.folder}`}
					location={where.chosen}
					route={route}
					session={session}
				/>
			);
	}
}

const NOW = ["now"] as const;
const NONE = [] as const;

function TourOf({
	session,
	conversation,
	location,
	route,
}: {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly location: Location;
	readonly route: Route;
}) {
	const { t } = useMessages(messages);
	useWarmCodeColors();
	const reviewed = useHeld(Vcs, { session }, NONE);
	const hold = useHeld(TourHere, { session, conversation }, NOW);
	const review = reviewed.kind === "ready" ? reviewed.held.plain : undefined;
	const here = hold.kind === "ready" ? hold.held : undefined;
	const now = here?.data.now;
	const tour = now?.tour ?? null;
	const turns = useTurnEnds(session, conversation);
	const making = useStillMaking(now?.making ?? null);
	// Read again when the agent is done with something, and when a tour came: its files are the ones of then.
	const change = useAsked(review === undefined ? undefined : `${turns} ${tour?.at}`, (ctx) =>
		changeAt(review!, location, ctx),
	);
	const reader = here?.can.read;
	const since = useAsked(reader === undefined || tour === null ? undefined : `${turns} ${tour.at}`, async (ctx) => ({
		of: tour?.at,
		paths: await reader!.since({}, ctx),
	}));
	const action = useAction(here?.can.send);
	for (const each of [reviewed, hold]) {
		if (each.kind === "unavailable") return <NotAvailable />;
		if (each.kind === "failed") return <ErrorLine text={each.error} />;
	}
	if (change.kind === "failed") return <ErrorLine text={change.error} />;
	if (review === undefined || now === undefined || change.kind === "loading") return <RowNote>{t("loading")}</RowNote>;
	if (change.value === undefined) return <RowNote>{t("noChange")}</RowNote>;
	const sender = here?.can.send;
	const make =
		sender === undefined
			? undefined
			: async () => {
					const done = await action.run((ctx) => sender.make({}, ctx));
					if (done.kind === "done" && route.value !== undefined) route.replace(undefined);
				};
	const press = { make, pending: action.pending, error: action.error };
	if (making) return <Making change={change.value} />;
	if (tour === null || tour.root !== change.value.root)
		return <Offer change={change.value} press={press} problem={now.problem} />;
	return (
		<Shown
			change={change.value}
			conversation={conversation}
			key={tour.at}
			location={location}
			press={press}
			problem={now.problem}
			review={review}
			route={route}
			session={session}
			since={since.kind === "ready" && since.value.of === tour.at ? since.value.paths : NONE}
			tour={tour}
			why={since.kind === "failed" ? since.error : undefined}
		/>
	);
}

const CONVERSATIONS = ["conversations"] as const;

/** How many of the agent's turns ended since the pane is there: its files may be others then. */
function useTurnEnds(session: SessionId, conversation: ConversationKey): number {
	const agent = useSessionAgent(session, CONVERSATIONS);
	const rows = agent.kind === "ready" ? agent.held.data.conversations.rows : undefined;
	const busy = rows?.find((row) => row.conversation === conversation)?.run.kind === "busy";
	const [ends, setEnds] = useState(0);
	const was = useRef(busy);
	useEffect(() => {
		if (was.current && !busy) setEnds((count) => count + 1);
		was.current = busy;
	}, [busy]);
	return ends;
}

/** Whether one is being made, as `since` says: not for ever, if what made it is gone. */
function useStillMaking(since: number | null): boolean {
	const [over, setOver] = useState<number>();
	useEffect(() => {
		if (since === null) return;
		const timer = setTimeout(() => setOver(since), Math.max(0, since + MAKING_MAX - Date.now()));
		return () => clearTimeout(timer);
	}, [since]);
	return since !== null && over !== since;
}

/** The press that has one made, for whoever may. */
type Press = {
	readonly make: (() => Promise<void>) | undefined;
	readonly pending: boolean;
	readonly error: string | undefined;
};

/** How much there is to look at. */
function Size({ change }: { readonly change: Change }) {
	const { t } = useMessages(messages);
	const { entries, base, cut } = change;
	const sum = (of: (entry: Change["entries"][number]) => number) => entries.reduce((all, entry) => all + of(entry), 0);
	const count = sum((entry) => entry.count);
	return (
		<>
			<p className={styles.size} data-tung-tour-size={count}>
				{base === "" ? t("changed", count) : t("against", count, base)}
				<Counts additions={sum((entry) => entry.additions)} deletions={sum((entry) => entry.deletions)} />
			</p>
			{cut ? <RowNote>{t("cut")}</RowNote> : null}
		</>
	);
}

function Why({ problem }: { readonly problem: Problem | null }) {
	const { t } = useMessages(messages);
	if (problem === null) return null;
	const { kind, why } = problem;
	return (
		<div data-tung-tour-problem={kind}>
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

/** No tour yet: what one is, and the press. */
function Offer({
	change,
	press,
	problem,
}: {
	readonly change: Change;
	readonly press: Press;
	readonly problem: Problem | null;
}) {
	const { t } = useMessages(messages);
	return (
		<Empty change={change} state="none">
			<p>{t(press.make === undefined ? "noTour" : "offer")}</p>
			<Why problem={problem} />
			<ErrorLine text={press.error} />
			{press.make === undefined ? null : (
				<>
					<Button
						className={styles.make}
						data-tung-tour-make=""
						onClick={() => void press.make?.()}
						pending={press.pending}
					>
						{t("make")}
					</Button>
					<p className={styles.quiet}>{t("asks")}</p>
				</>
			)}
		</Empty>
	);
}

function Making({ change }: { readonly change: Change }) {
	const { t } = useMessages(messages);
	return (
		<Empty change={change} state="making">
			<p aria-live="polite" className={styles.making}>
				{t("making")}
			</p>
			<p className={styles.quiet}>{t("makingText")}</p>
		</Empty>
	);
}

function Empty({
	change,
	state,
	children,
}: {
	readonly change: Change;
	readonly state: string;
	readonly children: ReactNode;
}) {
	return (
		<div className={styles.pane} data-tung-tour={state}>
			<div className={styles.empty}>
				<span aria-hidden="true" className={styles.mark}>
					<StepsIcon />
				</span>
				<Size change={change} />
				{children}
			</div>
		</div>
	);
}

/** What a comment says before it is sent, by its step: going to another step loses none. */
export type Drafts = ReadonlyMap<string, string>;

function Shown({
	tour,
	change,
	since,
	why,
	press,
	problem,
	route,
	review,
	location,
	session,
	conversation,
}: {
	readonly tour: Tour;
	readonly change: Change;
	/** The files that are not as the tour read them. */
	readonly since: readonly string[];
	readonly why: string | undefined;
	readonly press: Press;
	readonly problem: Problem | null;
	readonly route: Route;
	readonly review: Parameters<typeof changeAt>[0];
	readonly location: Location;
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}) {
	const { t } = useMessages(messages);
	const [drafts, setDrafts] = useState<Drafts>(new Map());
	const steps = useMemo(() => arranged(tour.steps, change.entries), [tour, change]);
	// Fewer steps than the address says, once files are gone: the last there is.
	const number = route.value === undefined ? undefined : Math.min(route.value, steps.length);
	const step = number === undefined ? undefined : steps[number - 1];
	const stale =
		since.length === 0 ? null : (
			<div className={styles.stale} data-tung-tour-stale={since.length}>
				<span>{t("since", since.length)}</span>
				{press.make === undefined ? null : (
					<Button
						data-tung-tour-again=""
						density="compact"
						hierarchy="tertiary"
						onClick={() => void press.make?.()}
						pending={press.pending}
					>
						{t("again")}
					</Button>
				)}
			</div>
		);
	const notes = (
		<>
			{stale}
			<Why problem={problem} />
			<ErrorLine text={press.error ?? why} />
		</>
	);
	if (step !== undefined && number !== undefined)
		return (
			<StepView
				change={change}
				conversation={conversation}
				count={steps.length}
				draft={drafts.get(step.title) ?? ""}
				go={(to) => route.go(to)}
				key={number}
				location={location}
				notes={notes}
				number={number}
				onDraft={(words) => setDrafts((now) => new Map(now).set(step.title, words))}
				review={review}
				session={session}
				since={since}
				step={step}
			/>
		);
	return (
		<div className={styles.pane} data-tung-tour="overview">
			<div className={styles.scroll}>
				<Size change={change} />
				{notes}
				<ol className={styles.steps}>
					{steps.map((each, at) => (
						<li key={each.files[0]}>
							<Glance number={at + 1} onOpen={() => route.go(at + 1)} step={each} />
						</li>
					))}
				</ol>
				{since.length > 0 || press.make === undefined ? null : (
					<Button
						className={styles.again}
						data-tung-tour-again=""
						density="compact"
						hierarchy="tertiary"
						onClick={() => void press.make?.()}
						pending={press.pending}
					>
						{t("again")}
					</Button>
				)}
			</div>
			<footer className={styles.foot}>
				<Button className={styles.next} data-tung-tour-next="" onClick={() => route.go(1)}>
					{t("start")}
				</Button>
			</footer>
		</div>
	);
}

/** One step in the overview. */
function Glance({
	step,
	number,
	onOpen,
}: {
	readonly step: Step;
	readonly number: number;
	readonly onOpen: () => void;
}) {
	const { t } = useMessages(messages);
	const { title, text, files, rest } = step;
	return (
		<button className={styles.glance} data-tung-tour-step={number} onClick={onOpen} type="button">
			<span aria-hidden="true" className={styles.number}>
				{number}
			</span>
			<span className={styles.words}>
				<strong>{rest ? t("rest") : title}</strong>
				<span>{rest ? t("restText") : text}</span>
				<small>{t("files", files.length)}</small>
			</span>
		</button>
	);
}
