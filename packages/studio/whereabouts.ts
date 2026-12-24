// Which sessions are Coding's, and the place each is in by name. A place of a kind another plugin made, where that
// plugin has an app of its own (Tutor's), is that app's: its sessions show there and nowhere here, as Coding's own
// sidebar leaves them out.
import { Pi } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { Apps, type Destination, useRegistry, useTargetNames } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import type { SessionRow } from "./awake.ts";
import { isOthers } from "./others.ts";

/** Named, as a link from Home would else stay in Home. */
export const IN_CODING: Destination = { kind: "app", app: CodingApp };

export function useCodings(rows: readonly SessionRow[]): {
	/** `rows` that are Coding's; one whose place isn't known yet waits. */
	readonly rows: readonly SessionRow[];
	readonly placeOf: (row: SessionRow) => string;
} {
	const parents = useMemo(() => [...new Set(rows.map((row) => row.parent))], [rows]);
	const { loading, workspaces } = useTargetNames({ workspaces: parents });
	const apps = useRegistry(Apps);
	return useMemo(() => {
		const others = [...(apps?.byId.values() ?? [])].flatMap(({ value }) =>
			value.listed && value.id !== CodingApp ? [value.id] : [],
		);
		return {
			rows: rows.filter((row) => {
				const place = workspaces.get(row.parent);
				if (place === undefined) return !loading;
				return place.kind === Pi.name || place.kind === Project.name || !isOthers(place.kind, others);
			}),
			placeOf: (row) => {
				const place = workspaces.get(row.parent);
				return place === undefined || place.kind === Pi.name ? "" : place.name;
			},
		};
	}, [rows, loading, workspaces, apps]);
}
