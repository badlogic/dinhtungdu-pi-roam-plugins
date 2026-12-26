// One row of Home: a session as its creature, anything else as its icon; its name, one line where there is something to
// say, and at the end when.
import { type SelectionRow, sessionOf, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ROOT_MAIN, type SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { type Destination, useHeld, useKindIcon, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ComponentType, useMemo } from "react";
import type { Entry } from "./agenda.ts";
import type { SessionRow } from "./awake.ts";
import { CreatureTile } from "./creature.tsx";
import { type Doing, doingOf } from "./doing.ts";
import styles from "./home.module.css";
import { messages } from "./messages.ts";
import { IN_CODING, type usePlaces } from "./whereabouts.ts";

/** What the entries are of, as Pi's lists have them. */
export type Known = Pick<ReturnType<typeof usePlaces>, "appOf" | "placeOf"> & {
	readonly session: (id: string) => SessionRow | undefined;
	readonly thing: (id: string) => SelectionRow<ThingId> | undefined;
};

export function Row({ entry, known, says }: { readonly entry: Entry; readonly known: Known; readonly says: boolean }) {
	const { of, group, name, line, at } = entry;
	const kindIcon = useKindIcon();
	const href = useHref(entry, known);
	const about = entry.says === undefined ? undefined : known.session(entry.says);
	const row =
		of.is === "session" ? known.session(of.session.id) : of.is === "thing" ? known.thing(of.thing.id) : undefined;
	const place = row === undefined ? "" : known.placeOf(row);
	return (
		<a className={styles.row} data-studio-card={of.is === "session" ? of.session.id : entry.key} href={href}>
			{of.is === "session" ? (
				<CreatureTile
					id={of.session.id}
					mood={entry.waits === undefined ? of.session.mood : "wants"}
					size={24}
					stand="card"
				/>
			) : (
				<Sign Icon={of.is === "given" ? of.row.Icon : kindIcon(row?.kind as SelectionRow["kind"])} group={group} />
			)}
			<span className={styles.words}>
				<span className={styles.name} data-studio-name="">
					{name}
				</span>
				{line !== undefined && line !== "" ? (
					<Line working={group === "now"}>{line}</Line>
				) : says && about !== undefined ? (
					<At row={about} working={group === "now"} />
				) : null}
			</span>
			<span className={styles.meta}>
				{place === "" || place === name ? null : <span className={styles.place}>{place}</span>}
				{group !== "next" ? (
					<TimeAgo at={at as SelectionRow["touchedAt"]} className={styles.time} />
				) : at > Date.now() ? (
					<Clock at={at} />
				) : null}
			</span>
		</a>
	);
}

/** Where a press goes: to what waits, else to what it is of. */
function useHref({ waits, of }: Entry, { session, thing, appOf }: Known): string {
	const links = useLinks();
	const inApp = (row: Pick<SessionRow, "parent"> | undefined): Destination => {
		const app = row === undefined ? undefined : appOf(row);
		return app === undefined ? IN_CODING : { kind: "app", app };
	};
	const id = waits ?? (of.is === "session" ? of.session.id : undefined);
	if (id !== undefined) return links.href({ kind: "workspace", workspace: id as WorkspaceId }, inApp(session(id)));
	if (of.is === "given") return of.row.href;
	const row = of.is === "thing" ? thing(of.thing.id) : undefined;
	return row === undefined ? "" : links.href({ kind: "thing", workspace: row.parent, thing: row.row }, inApp(row));
}

/** What is no session has its icon where a session has its creature. */
function Sign({ Icon, group }: { readonly Icon: ComponentType; readonly group: Entry["group"] }) {
	return (
		<span aria-hidden="true" className={styles.sign} data-studio-wants={group === "needs" ? "" : undefined}>
			<Icon />
		</span>
	);
}

function Clock({ at }: { readonly at: number }) {
	const { locale } = useMessages(messages);
	return (
		<time className={styles.time} dateTime={new Date(at).toISOString()}>
			{new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at)}
		</time>
	);
}

function Line({ working, children }: { readonly working: boolean; readonly children: string }) {
	return (
		<span className={styles.line}>
			{working ? <WorkingMark working /> : null}
			<span className={styles.said} key={children}>
				{children}
			</span>
		</span>
	);
}

const VIEW = ["view"] as const;

/** What it is doing, or the words it waits on. */
function At({ row, working }: { readonly row: SessionRow; readonly working: boolean }) {
	const { t } = useMessages(messages);
	const conversation = ((row.summary as SessionSummary | null)?.main ?? ROOT_MAIN) as ConversationKey;
	const hold = useHeld(AgentConversation, { session: sessionOf(row.row), conversation }, VIEW);
	const view = hold.kind === "ready" ? hold.held.data.view : null;
	const doing = useMemo(() => doingOf(view), [view]);
	const say = (now: Doing | undefined): string => {
		if (now === undefined) return working ? t("thinking") : "";
		switch (now.kind) {
			case "said":
				return now.text;
			case "script":
				return t("script");
			case "does":
				return t(now.verb, now.what);
		}
	};
	return <Line working={working}>{say(doing)}</Line>;
}
