// What this plugin tells `tung.notify` of what it writes to a session: the person waits for what the agent says once its work
// failed for the last time, and not for what it answers while it is still mending. With that plugin off nothing reads it.
//
// A copy of `Origins` in packages/notify/contract.worker.ts, as a plugin's build takes nothing from a folder beside it.
// `test/copies.test.ts` holds the two to each other.
import { plugin } from "@earendil-works/pi-roam/v1";
import { type Tried, TriedEntry } from "./contract.ts";

export type Origin = { readonly waits: boolean; readonly asks: boolean; readonly fails: boolean };
export type Origins = readonly { readonly kind: string; of(data: unknown): Origin }[];
export const Origins = plugin("tung.notify").registry<Origins, Origins>("origins", { version: 1 });

export const ORIGINS: Origins = [
	{
		kind: TriedEntry.kind,
		of: (data) => {
			const over = (data as Tried).then === "over";
			return { waits: over, asks: over, fails: true };
		},
	},
];
