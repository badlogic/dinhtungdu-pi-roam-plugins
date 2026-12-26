// What other plugins have for Home (`home-rows.ts`), as each tells it.
import { Components, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import type { Given } from "./agenda.ts";
import { HOME_ROWS, type HomeRow, type HomeSource } from "./home-rows.ts";

/** What each said last, for the time one of them takes long. */
const said = new Map<string, readonly HomeRow[]>();

/** `sources`: draws nothing, and has to be drawn for `given` to come. `told`: every source has said what it has now. */
export function useGiven(): { readonly given: readonly Given[]; readonly told: boolean; readonly sources: ReactNode } {
	const registered = useRegistry(Components);
	const [rows, setRows] = useState<ReadonlyMap<string, readonly HomeRow[]>>(() => new Map(said));
	// What was said before Home was left may be over: a list drawn from it would change places a moment later.
	const [heard, setHeard] = useState<ReadonlySet<string>>(new Set());
	const tell = useCallback((source: string, now: readonly HomeRow[]) => {
		said.set(source, now);
		setHeard((before) => (before.has(source) ? before : new Set(before).add(source)));
		setRows((before) => (before.get(source) === now ? before : new Map(before).set(source, now)));
	}, []);
	const all = useMemo(
		() =>
			[...(registered ?? [])].flatMap(([source, { value }]) =>
				source.startsWith(HOME_ROWS) ? [{ source, component: value.component as unknown as HomeSource }] : [],
			),
		[registered],
	);
	return {
		given: useMemo(
			() => all.flatMap(({ source }) => (rows.get(source) ?? []).map((row) => ({ source, row }))),
			[all, rows],
		),
		told: registered !== undefined && all.every(({ source }) => heard.has(source)),
		sources: all.map(({ source, component }) => (
			<Source component={component} key={source} source={source} tell={tell} />
		)),
	};
}

function Source({
	source,
	component: Component,
	tell,
}: {
	readonly source: string;
	readonly component: HomeSource;
	readonly tell: (source: string, rows: readonly HomeRow[]) => void;
}) {
	const onRows = useCallback((rows: readonly HomeRow[]) => tell(source, rows), [source, tell]);
	return <Component onRows={onRows} />;
}
