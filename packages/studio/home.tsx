// Home: ask for something new, or pick up what is going on. Pi's own start composer, and under it Coding's sessions in
// one column: the ones that need the person, the ones at work, then the rest by when they were last touched.
import { Button } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type SessionId, sessionOf } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ROOT_MAIN, type SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { useAction, useHeld, useLinks, useMessages, useSelection, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { StartComposer } from "@earendil-works/pi-roam/v1/web/coding";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import { useMemo, useState } from "react";
import { moodOf, type SessionRow, useAwake } from "./awake.ts";
import { CreatureTile, type Mood } from "./creature.tsx";
import { type Doing, doingOf } from "./doing.ts";
import { useAsking } from "./globals.ts";
import styles from "./home.module.css";
import { messages } from "./messages.ts";
import { studioPlugin } from "./plugin.ts";
import { RecentSessions } from "./sessions.ts";
import { IN_CODING, useCodings } from "./whereabouts.ts";

const NONE: readonly SessionRow[] = [];

const INFO = ["info"] as const;
const LIST = { workspace: PI_WORKSPACE, screen: studioPlugin.id("home") };
/** How many of the rest show at first: what fits under the composer without a scroll. */
const FEW = 5;
/** How many of those awake say what they are at: each holds its conversation, which runs already. */
const SAYING = 6;

export function HomeView() {
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const root = pi.kind === "ready" ? pi.held.data.info.workspace : undefined;
	const links = useLinks();
	// What is begun here goes on in Coding.
	const started = (session: SessionId) => links.open({ kind: "workspace", workspace: session }, IN_CODING);
	return (
		<div className={styles.home} data-studio-home="">
			<div className={styles.start}>
				{root === undefined ? null : <StartComposer onStarted={started} place={root} />}
			</div>
			<Sessions />
		</div>
	);
}

function Sessions() {
	const { t } = useMessages(messages);
	const { rows: awake, placeOf: placeOfAwake } = useCodings(useAwake());
	const recent = useSelection(RecentSessions, LIST);
	const action = useAction();
	const [all, setAll] = useState(false);
	const { rows, placeOf } = useCodings(recent.kind === "ready" ? recent.rows : NONE);

	const asking = useAsking();
	const asks = (row: SessionRow) => asking.has(sessionOf(row.row));
	const up = new Set(awake.map((row) => row.row));
	const asleep = rows.filter((row) => !up.has(row.row));
	const needs = [...awake.filter((row) => moodOf(row) !== "working" || asks(row)), ...asleep.filter(asks)];
	const works = awake.filter((row) => moodOf(row) === "working" && !asks(row));
	const rest = asleep.filter((row) => !asks(row));
	const shown = all ? rest : rest.slice(0, FEW);
	const more = recent.kind === "ready" && (rest.length > shown.length || (all && recent.moreAfter));

	return (
		<div className={styles.sessions} data-studio-rises="">
			<Group
				asking={asking}
				name={t("needs")}
				placeOf={(row) => placeOfAwake(row) || placeOf(row)}
				rows={needs}
				says
			/>
			<Group name={t("working")} placeOf={placeOfAwake} rows={works} says />
			<Group name={t("earlier")} placeOf={placeOf} rows={shown} />
			{more ? (
				<Button
					className={styles.more}
					hierarchy="tertiary"
					onClick={() => {
						if (!all) setAll(true);
						else if (recent.kind === "ready") action.run((ctx) => recent.more(ctx));
					}}
					pending={action.pending}
				>
					{t("more")}
				</Button>
			) : null}
		</div>
	);
}

function Group({
	name,
	rows,
	placeOf,
	says = false,
	asking,
}: {
	readonly name: string;
	/** What a session of theirs asks. */
	readonly asking?: ReadonlyMap<string, string>;
	readonly rows: readonly SessionRow[];
	readonly placeOf: (row: SessionRow) => string;
	readonly says?: boolean;
}) {
	if (rows.length === 0) return null;
	return (
		<section className={styles.group}>
			<h2 className={styles.heading}>{name}</h2>
			<ul className={styles.rows}>
				{rows.map((row, at) => (
					<li key={row.row}>
						<Row
							asks={asking?.get(sessionOf(row.row))}
							place={placeOf(row)}
							row={row}
							says={says && at < SAYING}
						/>
					</li>
				))}
			</ul>
		</section>
	);
}

function Row({
	row,
	place,
	says,
	asks,
}: {
	readonly row: SessionRow;
	readonly place: string;
	readonly says: boolean;
	readonly asks: string | undefined;
}) {
	const links = useLinks();
	const mood = asks === undefined ? moodOf(row) : "wants";
	return (
		<a
			className={styles.row}
			data-studio-card={row.row}
			href={links.href({ kind: "workspace", workspace: row.row }, IN_CODING)}
		>
			<CreatureTile id={row.row} mood={mood} size={24} stand="card" />
			<span className={styles.words}>
				<span className={styles.name} data-studio-name="">
					{row.name}
				</span>
				{asks !== undefined ? (
					<span className={styles.line}>
						<span className={styles.said}>{asks}</span>
					</span>
				) : says ? (
					<Line mood={mood} row={row} />
				) : null}
			</span>
			<span className={styles.meta}>
				{/* A project's own conversation has its name already. */}
				{place === "" || place === row.name ? null : <span className={styles.place}>{place}</span>}
				<TimeAgo at={row.touchedAt} className={styles.time} />
			</span>
		</a>
	);
}

const VIEW = ["view"] as const;

/** What it is doing, or the words it waits on. */
function Line({ row, mood }: { readonly row: SessionRow; readonly mood: Mood }) {
	const { t } = useMessages(messages);
	const conversation = ((row.summary as SessionSummary | null)?.main ?? ROOT_MAIN) as ConversationKey;
	const hold = useHeld(AgentConversation, { session: sessionOf(row.row), conversation }, VIEW);
	const view = hold.kind === "ready" ? hold.held.data.view : null;
	const doing = useMemo(() => doingOf(view), [view]);
	const say = (now: Doing | undefined): string => {
		if (now === undefined) return mood === "working" ? t("thinking") : "";
		switch (now.kind) {
			case "said":
				return now.text;
			case "script":
				return t("script");
			case "does":
				return t(now.verb, now.what);
		}
	};
	const words = say(doing);
	return (
		<span className={styles.line}>
			{mood === "working" ? <WorkingMark working /> : null}
			<span className={styles.said} key={words}>
				{words}
			</span>
		</span>
	);
}
