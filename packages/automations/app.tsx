// The Automations app: all there are in this Pi, what runs now first, then by when they run next.
import { Button, Heading, Text } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, ThingPlace, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	type AppProps,
	ErrorLine,
	HostedView,
	type ThingViewProps,
	useAction,
	useHeld,
	useHeldEach,
	useMessages,
	useSelection,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { About, useAsked } from "./about.tsx";
import styles from "./automations.module.css";
import { AllAutomations, AutomationKind, type State } from "./contract.ts";
import { NewSheet } from "./form.tsx";
import { messages } from "./messages.ts";
import { useNow } from "./moments.ts";
import { ROW_READ, Row } from "./row.tsx";
import { NEVER } from "./rules.ts";
import { useNext } from "./states.ts";

export function AutomationsAppView({ focus, path, route }: AppProps) {
	const place = path.at(-1);
	const target = focus ?? (place === undefined ? null : ({ kind: "workspace", workspace: place.workspace } as const));
	if (target === null) return <All />;
	return (
		<HostedView
			onPiece={(piece, how) => (how === "push" ? route.go(route.value, piece) : route.replace(route.value, piece))}
			piece={route.inner}
			target={target}
		/>
	);
}

/** What runs now, then what comes next, then what is paused or over. */
const rank = ({ running, on, due }: State): number => (running !== null ? 0 : on && due !== null ? due : NEVER);

function All() {
	const { t } = useMessages(messages);
	const now = useNow();
	const sheet = useSheet();
	const action = useAction();
	const all = useSelection(AllAutomations, { workspace: PI_WORKSPACE });
	const rows = all.kind === "ready" ? all.rows : NONE;
	const params = useMemo(() => rows.map(({ row, parent }) => ({ workspace: parent, thing: row })), [rows]);
	const holds = useHeldEach(AutomationKind.contract, params, ROW_READ);
	const cards = rows
		.flatMap((row, at) => {
			const hold = holds[at];
			return hold?.kind === "ready" ? [{ row, held: hold.held, rank: rank(hold.held.data.now) }] : [];
		})
		.sort((a, b) => a.rank - b.rank);
	const add = () => sheet.open("new-automation");
	return (
		<div className={styles.page} data-automations="">
			<header className={styles.head}>
				<Heading level={1} size={2}>
					{t("app")}
				</Heading>
				{rows.length === 0 ? null : (
					<Button aria-label={t("add")} data-automation-new="" hierarchy="primary" onClick={add}>
						<AddIcon />
						{t("new")}
					</Button>
				)}
			</header>
			{all.kind === "loading" ? null : all.kind === "failed" ? (
				<ErrorLine text={all.error} />
			) : all.kind === "unavailable" ? (
				<Text>{t("owners")}</Text>
			) : rows.length === 0 ? (
				<div className={styles.empty}>
					<p className={styles.quiet}>{t("empty")}</p>
					<Button data-automation-new="" hierarchy="primary" onClick={add}>
						<AddIcon />
						{t("add")}
					</Button>
				</div>
			) : (
				<ul className={styles.rows}>
					{cards.map(({ row, held }) => (
						<Row held={held} key={row.row} name={row.name} now={now} place={row.parent} thing={row.row} />
					))}
				</ul>
			)}
			{all.kind === "ready" && all.moreAfter ? (
				<Button
					hierarchy="tertiary"
					onClick={() => void action.run((ctx) => all.more(ctx))}
					pending={action.pending}
				>
					{t("more")}
				</Button>
			) : null}
			{sheet.isOpen("new-automation") ? <NewSheet onClose={() => sheet.close()} /> : null}
		</div>
	);
}

const NONE = [] as const;

const PLACE = ["workspace"] as const;
export const VIEW_READ = ["name", "now"] as const;

/** One by itself, where someone opens it from its project or its session: the page's tab has its name. */
export function AutomationScreen({ thing, held }: ThingViewProps<typeof AutomationKind, typeof VIEW_READ>) {
	// Not where it is seen from: a project's is seen from its sessions too.
	const lives = useHeld(ThingPlace, { thing }, PLACE);
	if (lives.kind === "failed") return <ErrorLine text={lives.error} />;
	return lives.kind === "ready" ? <Alone held={held} place={lives.held.data.workspace} thing={thing} /> : null;
}

function Alone({
	thing,
	held,
	place,
}: Pick<ThingViewProps<typeof AutomationKind, typeof VIEW_READ>, "thing" | "held"> & { readonly place: WorkspaceId }) {
	const now = useNow();
	const next = useNext();
	const { name, now: state } = held.data;
	const one = { held, name, place, thing };
	const { ask, asked } = useAsked(one);
	return (
		<div className={styles.alone} data-automation-page={thing}>
			<p className={styles.lead} data-automation-next="">
				{next(state, now)}
			</p>
			<About {...one} ask={ask} />
			{asked}
		</div>
	);
}
