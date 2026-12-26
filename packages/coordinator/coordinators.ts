// The coordinated workspaces the reader sees anywhere in Pi, and whether they may make one: what the app at home lists
// and what decides its tile. From the reader's own places (`RolePlaces`), which a person who has only one shared
// workspace may hold too: a Selection over Pi takes only people who are in Pi itself.

import { mayMake, PI_WORKSPACE, type RolePlaceRow, RolePlaces, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useHeld, useWatch, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { CoordinatedWorkspace } from "./contract.ts";

const LIST = ["list"] as const;

const INFO = ["info"] as const;

const EVERYWHERE = {
	under: PI_WORKSPACE,
	kind: CoordinatedWorkspace.name,
	containers: false,
	makes: "",
	activity: true,
} as const;

/** How the reader's coordinated workspaces stand: loading, failed with its words, or there. */
export type Coordinators =
	| { readonly kind: "loading" }
	| { readonly kind: "failed"; readonly error: string }
	| { readonly kind: "ready"; readonly rows: readonly RolePlaceRow[] };

/** The coordinated workspaces the reader sees, wherever they are. */
export function useCoordinators(): Coordinators {
	const hold = useHeld(RolePlaces, EVERYWHERE, LIST);
	return useMemo(() => {
		switch (hold.kind) {
			case "loading":
			case "failed":
				return hold;
			// Nowhere in this Pi: nothing to list.
			case "unavailable":
				return { kind: "ready", rows: [] };
			case "ready":
				return { kind: "ready", rows: hold.held.data.list.rows };
		}
	}, [hold]);
}

/**
 * Pi's own id where the reader may make a coordinated workspace right below it; `undefined` where they may not, and
 * until known. Its id, never `PI_WORKSPACE`: a make form asks for the machines there by it.
 */
export function usePiToMakeIn(): WorkspaceId | undefined {
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const makes = useWatch(pi.kind === "ready" ? pi.held.can.present?.makes : undefined);
	if (pi.kind !== "ready" || makes === undefined || !mayMake(makes, CoordinatedWorkspace)) return undefined;
	return pi.held.data.info.workspace;
}
