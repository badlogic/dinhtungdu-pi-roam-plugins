// The tour's pane: what of the change and its tour is there, and so what is shown: the press that has one made
// (`offer.tsx`), its steps at a glance (`overview.tsx`) or one of them (`step.tsx`).
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey, Location } from "@earendil-works/pi-roam/v1/harness";
import { Vcs } from "@earendil-works/pi-roam/v1/vcs";
import {
	ErrorLine,
	NotAvailable,
	RowNote,
	useAction,
	useHeld,
	useMessages,
	useWarmCodeColors,
} from "@earendil-works/pi-roam/v1/web";
import { useConversationLocation, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAsked } from "./asked.ts";
import { type Draft, NO_DRAFT } from "./comment.tsx";
import { MAKING_MAX, type Problem, type Tour, TourHere } from "./contract.ts";
import { messages } from "./messages.ts";
import { Empty, Offer, type Press } from "./offer.tsx";
import { Overview } from "./overview.tsx";
import { type Change, changeAt } from "./read.ts";
import { arranged } from "./rules.ts";
import { Eye, useWhileSeen } from "./seen.tsx";
import { StepView } from "./step.tsx";

type Route = SidePartProps<number | undefined>["route"];

export function TourPane({ session, conversation, route }: SidePartProps<number | undefined>) {
	const { t } = useMessages(messages);
	const where = useConversationLocation(session, conversation);
	const [seen, setSeen] = useState(true);
	switch (where.kind) {
		case "loading":
			return <RowNote>{t("loading")}</RowNote>;
		case "unavailable":
			return <NotAvailable />;
		case "failed":
			return <ErrorLine text={where.error} />;
		case "ready":
			if (where.chosen === null)
				return (
					<Empty state="nowhere">
						<p>{t("nowhere")}</p>
					</Empty>
				);
			return (
				<>
					<Eye onSeen={setSeen} />
					<TourOf
						conversation={where.key}
						key={`${where.key}\n${where.chosen.machine}\n${where.chosen.folder}`}
						location={where.chosen}
						route={route}
						seen={seen}
						session={session}
					/>
				</>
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
	seen,
}: {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly location: Location;
	readonly route: Route;
	/** The pane is on the screen. */
	readonly seen: boolean;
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
	// Read again when the agent is done with something, and when a tour came: its files are the ones of then. It reads
	// every patch, so only while someone looks, and once more when they are back.
	const state = useWhileSeen(`${turns} ${tour?.at}`, seen);
	const change = useAsked(review === undefined ? undefined : state, (ctx) => changeAt(review!, location, ctx));
	const reader = here?.can.read;
	const since = useAsked(reader === undefined || tour === null ? undefined : state, async (ctx) => ({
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
	if (change.value === undefined)
		return (
			<Empty state="nothing">
				<p>{t("noChange")}</p>
			</Empty>
		);
	const sender = here?.can.send;
	const make =
		sender === undefined
			? undefined
			: async () => {
					const done = await action.run((ctx) => sender.make({}, ctx));
					if (done.kind === "done" && route.value !== undefined) route.replace(undefined);
				};
	const press = { make, pending: action.pending, error: action.error };
	if (making || tour === null || tour.root !== change.value.root)
		return <Offer change={change.value} making={making} press={press} problem={now.problem} />;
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

/**
 * How many of the agent's turns ended since the pane is there: its files may be others then. A copy of Pi's own, which
 * it doesn't give out (`plugins/vcs/turns.ts`).
 */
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
	const [drafts, setDrafts] = useState<ReadonlyMap<string, Draft>>(new Map());
	const [seen, setSeen] = useState<ReadonlySet<number>>(new Set());
	const steps = useMemo(() => arranged(tour.steps, change.entries), [tour, change]);
	// Fewer steps than the address says, once files are gone: the last there is.
	const number = route.value === undefined ? undefined : Math.min(route.value, steps.length);
	useEffect(() => {
		if (number !== undefined) setSeen((now) => new Set([...now].filter((each) => each !== number)).add(number));
	}, [number]);
	const step = number === undefined ? undefined : steps[number - 1];
	if (step !== undefined && number !== undefined)
		return (
			<StepView
				change={change}
				conversation={conversation}
				count={steps.length}
				draft={drafts.get(step.title) ?? NO_DRAFT}
				go={(to) => route.go(to)}
				location={location}
				number={number}
				onDraft={(draft) => setDrafts((now) => new Map(now).set(step.title, draft))}
				review={review}
				session={session}
				since={since}
				step={step}
			/>
		);
	return (
		<Overview
			change={change}
			go={(to) => route.go(to)}
			press={press}
			problem={problem}
			seen={seen}
			stale={since.length}
			steps={steps}
			why={why}
		/>
	);
}
