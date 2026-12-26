// What Home shows of the automations (`at-home.ts`): the ones whose last run failed, the ones that run now, and of all that
// run today by the clock the next one. One that runs every so often is always about to, and says nothing by that.
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { useHeldEach, useLinks, useMessages, useSelection } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo } from "react";
import { type HomeRow, homeRows } from "./at-home.ts";
import { AllAutomations, AutomationKind, AutomationsApp, type State } from "./contract.ts";
import { ClockIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { useNow } from "./moments.ts";
import { automationsPlugin } from "./plugin.ts";
import { homeStands, nextToday } from "./states.ts";

const READ = ["now"] as const;
const NONE = [] as const;
const LIST = { workspace: PI_WORKSPACE, screen: automationsPlugin.id("on-home") };

function OnHome({ onRows }: { readonly onRows: (rows: readonly HomeRow[]) => void }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const now = useNow();
	const all = useSelection(AllAutomations, LIST);
	const listed = all.kind === "ready" ? all.rows : NONE;
	const holds = useHeldEach(
		AutomationKind.contract,
		useMemo(() => listed.map(({ row, parent }) => ({ workspace: parent, thing: row })), [listed]),
		READ,
	);
	const known = listed.flatMap((row, at) => {
		const hold = holds[at];
		return hold?.kind === "ready" ? [{ ...row, state: hold.held.data.now as State }] : [];
	});
	const loading = all.kind === "loading" || holds.some(({ kind }) => kind === "loading");
	const next = nextToday(known, now);
	const rows = known.flatMap((one): HomeRow[] => {
		const { row, name, parent, state } = one;
		const stands = homeStands(state, now);
		const own = { id: row, name, Icon: ClockIcon };
		const session = (stands === "running" ? state.running : state.last)?.session ?? undefined;
		// What came of it, else the automation itself.
		const href =
			stands !== undefined && session !== undefined
				? links.href({ kind: "workspace", workspace: session }, { kind: "app", app: CodingApp })
				: links.href({ kind: "thing", workspace: parent, thing: row }, { kind: "app", app: AutomationsApp });
		const about = { ...own, href, ...(session === undefined ? {} : { session }) };
		if (stands === "failed")
			return [
				{ ...about, when: "needs", at: state.last?.at ?? now, line: t("runFailedWhy", state.last?.why ?? "") },
			];
		if (stands === "running") return [{ ...about, when: "now", at: state.running?.at ?? now, line: t("working") }];
		return one === next && state.due !== null ? [{ ...own, href, when: "next", at: state.due }] : [];
	});
	// Told again only when something of it changed.
	const told = JSON.stringify(rows);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `told` is what `rows` say.
	useEffect(() => {
		if (!loading) onRows(rows);
	}, [onRows, loading, told]);
	return null;
}

export const ON_HOME = homeRows(automationsPlugin.name, OnHome);
