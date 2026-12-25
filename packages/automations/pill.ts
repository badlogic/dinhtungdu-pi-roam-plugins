// What a pill over the message box can do of this plugin's, for `tung.replies`: the page's half. The server's says when it
// fits (`pills.server.ts`).
import type { Context, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useHeld, useMakeIn, useMessageText } from "@earendil-works/pi-roam/v1/web";
import { type AutomationId, AutomationKind } from "./contract.ts";
import { ClockIcon } from "./icon.tsx";
import { inAnHour } from "./later.ts";
import { messages } from "./messages.ts";
import type { PillAction } from "./pills.web.ts";
import { LATER_PILL } from "./plugin.ts";

const NO_READ = [] as const;
/** Deletes the one that was made. */
const takenBack = (workspace: WorkspaceId, thing: ThingId) => () => {
	const hold = useHeld(AutomationKind.contract, { workspace, thing: thing as AutomationId }, NO_READ);
	const steer = hold.kind === "ready" ? hold.held.can.steer : undefined;
	return steer && ((context: Context) => steer.remove({}, context));
};

export const PILLS: readonly PillAction[] = [
	{
		id: LATER_PILL,
		title: messages.message("pillLater"),
		icon: ClockIcon,
		use: ({ session }) => {
			const makeIn = useMakeIn();
			const text = useMessageText();
			const workspace = session as string as WorkspaceId;
			return {
				run: async (context) => {
					const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
					const input = { prompt: text(messages.message("pillPrompt")), when: inAnHour(Date.now(), zone), zone };
					const name = text(messages.message("pillLater"));
					const { thing } = await makeIn(workspace, AutomationKind, { name, input }, context);
					return {
						said: messages.message("pillLaterDone", input.when.time),
						useUndo: takenBack(workspace, thing),
					};
				},
			};
		},
	},
];
