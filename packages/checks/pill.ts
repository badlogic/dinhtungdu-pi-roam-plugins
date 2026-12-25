// What a pill over the message box can do of this plugin's, for `tung.replies`: the page's half. The server's says when it
// fits (`pills.server.ts`).

import { TaskAltIcon, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { SessionChecks } from "./contract.ts";
import { ChecksPane } from "./mark.tsx";
import { messages } from "./messages.ts";
import type { PillAction } from "./pills.web.ts";
import { RUN_PILL } from "./plugin.ts";

const NO_READ = [] as const;

export const PILLS: readonly PillAction[] = [
	{
		id: RUN_PILL,
		title: messages.message("pill"),
		icon: TaskAltIcon,
		// The pane says how it goes.
		use: ({ session }) => {
			const hold = useHeld(SessionChecks, { session }, NO_READ);
			const side = useSessionSide();
			if (hold.kind === "loading") return "wait";
			if (hold.kind !== "ready" || side === undefined) return undefined;
			const { run } = hold.held.plain;
			return {
				run: async (context) => {
					side.open(ChecksPane);
					await run({}, context);
					return undefined;
				},
			};
		},
	},
];
