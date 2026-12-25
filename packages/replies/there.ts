// Whether another plugin is in this Pi and on. Asked first: a wait for one that isn't there holds the replies up, and is
// reported as a fault.
import type { ServerRuntime } from "@earendil-works/pi-roam/v1/server";

export const isThere = ({ plugins }: Pick<ServerRuntime, "plugins">, name: string): boolean =>
	plugins
		.rows()
		.all.some(
			({ manifest, verdict, switch: turned }) =>
				manifest?.name === name &&
				verdict.kind === "chosen" &&
				(turned?.kind === "required" || turned?.on === true),
		);
