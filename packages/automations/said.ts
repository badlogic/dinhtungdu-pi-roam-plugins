// What a run's session is told: the prompt, and under it that nobody is there and, for one that is late, how late.
import { agentTool } from "@earendil-works/pi-roam/v1";
import { AutomationKind } from "./contract.ts";
import type { Run } from "./rules.ts";
import { dayIn, timeIn } from "./when.ts";

/** `2 Mar, 09:00` in words any model reads the same: the day and the time as the zone's clocks had them. */
const at = (zone: string, moment: number) => `${dayIn(zone, moment)} ${timeIn(zone, moment)}`;

/** The tool a quiet run ends with when it has nothing to say. */
export const NOTHING_NEW = "nothing-new";

const QUIET = ` This automation is quiet: if there is nothing new for the person, call \`tools.${agentTool(AutomationKind.name, NOTHING_NEW)}({})\` \
in a script as your last step and write no answer, not even that all is fine: the chat then shows nothing of this run. Anything new, anything that went wrong and anything they have to decide you answer as usual.`;

export function told(
	name: string,
	prompt: string,
	zone: string,
	{ due, late, at: now }: Pick<Run, "due" | "late" | "at">,
	quiet = false,
): string {
	const when =
		due === null
			? "someone pressed Run now"
			: late
				? `it was due at ${at(zone, due)} and runs late, at ${at(zone, now)}, as Pi or this computer was off, or the run before it was still going. It makes up for every run missed until now`
				: `it was due at ${at(zone, due)}`;
	return `${prompt}\n\n(Automation "${name}": ${when}. Times are in ${zone}. Nobody may be reading along, so do it without asking back and end with what came of it.${quiet ? QUIET : ""})`;
}

/** A new session's name: which run it is. One run's is no other's, so a run cut off finds the session it had made. */
export const sessionName = (name: string, zone: string, { at: now }: Pick<Run, "at">): string =>
	`${name.slice(0, 150)}, ${at(zone, now)}`;
