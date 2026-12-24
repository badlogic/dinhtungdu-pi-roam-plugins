// The person's tutor workspace, right below Pi.
import { type ChildRow, compareNames } from "@earendil-works/pi-roam/v1";
import { TutorSpace } from "./contract.ts";

/** The tutor workspace among Pi's children: the first by name the person is present in. */
export function spaceAmong(rows: readonly ChildRow[]): ChildRow | undefined {
	return rows.filter((row) => row.kind === TutorSpace.name && row.presence.kind === "present").sort(compareNames)[0];
}
