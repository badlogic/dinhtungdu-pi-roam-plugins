// A finished piece's session is in the Archive after a while, where nobody can reach it: Pi opens one by taking it out
// first, as its Archive in the sidebar does at a press. So does this, for every way to a piece's session: a row, a card,
// a link in an old answer, a notification, the back button, an address. It acts on the arrival alone: a session put
// away while someone looks at it stays away. By the person's own rights; without them, or once the session is deleted,
// Pi says "Not available" as ever.
import {
	ArchivedPlace,
	BACKGROUND_CONTEXT,
	type Ctx,
	reportError,
	ThingsList,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { redirect, useHost, useLocate, useScreenId } from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { type TasksId, TasksKind } from "./contract.ts";

/** One arrival at a place: the history entry it is and where it led. */
type Arrival = {
	readonly screen: string;
	readonly place: WorkspaceId | undefined;
	readonly address: string;
	/** `away`: it can't be shown as it is. `settled`: nothing more to do about it, whatever becomes of the place. */
	readonly step: "looking" | "away" | "settled";
};

export function FinishedThreads() {
	const host = useHost();
	const screen = useScreenId();
	const route = useRoute();
	const place =
		(route.kind === "target" || route.kind === "at") && route.target.kind === "workspace"
			? route.target.workspace
			: undefined;
	const [known, setArrival] = useState<Arrival>();
	let arrival = known;
	// While it is away the entry's address may change under it: Pi leads up from a session it showed before.
	if (arrival === undefined || arrival.screen !== screen || (arrival.step !== "away" && arrival.place !== place)) {
		const address = location.pathname + location.search;
		arrival = { screen, place, address, step: place === undefined ? "settled" : "looking" };
		setArrival(arrival);
	}
	const { place: asked, step, address } = arrival;
	const target = useMemo(
		() =>
			asked === undefined || step === "settled" ? undefined : ({ kind: "workspace", workspace: asked } as const),
		[asked, step],
	);
	const { kind } = useLocate(target);
	if (step === "looking" && kind === "unavailable") setArrival({ ...arrival, step: "away" });
	const away = target !== undefined && kind === "unavailable";

	// biome-ignore lint/correctness/useExhaustiveDependencies: once for an arrival, wherever its address is led meanwhile.
	useEffect(() => {
		if (target === undefined || kind === "loading") return;
		const settle = () => setArrival((now) => (now?.screen === screen ? { ...now, step: "settled" } : now));
		if (kind !== "unavailable") {
			// Back where it led, once the session can be shown.
			if (kind === "ready" && step === "away" && place !== target.workspace) redirect(address);
			settle();
			return;
		}
		let left = false;
		host
			.root((ctx) => takeOut(target.workspace, ctx), BACKGROUND_CONTEXT)
			.catch((error: unknown) => {
				reportError("tasks: opening a finished piece's session", error);
				return false;
			})
			.then((out) => {
				if (!out && !left) settle();
			});
		return () => {
			left = true;
		};
	}, [host, target, kind, screen, address, step]);

	// Nothing rather than "Not available" while that is not yet known.
	useLayoutEffect(() => {
		if (!away) return;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync("[data-things-not-available] { visibility: hidden; }");
		document.adoptedStyleSheets.push(sheet);
		return () => {
			document.adoptedStyleSheets = document.adoptedStyleSheets.filter((one) => one !== sheet);
		};
	}, [away]);
	return null;
}

/** Takes a piece's session out of the Archive, as the person; false for any other place, and where they may not. */
async function takeOut(session: WorkspaceId, ctx: Ctx): Promise<boolean> {
	const from = await ctx.get(ArchivedPlace, { workspace: session }).catch(() => undefined);
	if (from === undefined) return false;
	const project = from.parent.value;
	const move = withTicks(await ctx.get(Workspace, { workspace: project }), "move");
	if (move === undefined || !(await isPiece(session, project, ctx))) return false;
	await move.archiveWorkspace({ workspace: session, archived: false }, ctx);
	return true;
}

async function isPiece(session: WorkspaceId, project: WorkspaceId, ctx: Ctx): Promise<boolean> {
	const listed = await (await ctx.get(ThingsList, { workspace: project, kind: TasksKind.name, from: "" })).list.watch(
		ctx,
	);
	const list = listed.value.rows.findLast((one) => one.from === null);
	await listed.stop();
	if (list === undefined) return false;
	const work = await ctx.get(TasksKind.contract, { workspace: project, thing: list.thing as TasksId });
	return work.tasks?.value.some((task) => task.session === session) === true;
}
