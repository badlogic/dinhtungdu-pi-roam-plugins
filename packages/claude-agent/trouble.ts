// What went wrong, in words for the person who reads the chat. Pi tries again by itself where it knows the words of a
// passing trouble, so those keep Claude's own; what lasts gets ours.
import type { SDKAssistantMessageError, SDKRateLimitInfo } from "@anthropic-ai/claude-agent-sdk";

export class Trouble extends Error {}

export const SIGN_IN = "claude auth login";
export const NOT_SIGNED_IN = `Claude Code isn't signed in on this machine. Run “${SIGN_IN}” in a terminal there, then send the message again.`;

const LIMITS: Readonly<Record<string, string>> = {
	five_hour: "5-hour",
	seven_day: "weekly",
	seven_day_opus: "weekly Opus",
	seven_day_sonnet: "weekly Sonnet",
};
const HOUR = 60 * 60 * 1000;

/** When a limit ends: a time today, or the day too. */
function ending(at: number, now: number): string {
	const time = new Date(at).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
	const day = new Date(at).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" });
	const today = new Date(at).toDateString() === new Date(now).toDateString();
	const left = Math.max(1, Math.round((at - now) / 60_000));
	const span = left < 60 ? `in ${left} min` : left * 60_000 < 24 * HOUR ? `in ${Math.round(left / 60)} h` : undefined;
	return `${today ? time : `${day}, ${time}`}${span === undefined ? "" : ` (${span})`}`;
}

/** The plan's limit in `info`, once it is reached. */
export function limited(info: SDKRateLimitInfo, now: number): string {
	const which = LIMITS[info.rateLimitType ?? ""];
	const what = `Your Claude plan's ${which === undefined ? "" : `${which} `}limit is reached.`;
	return info.resetsAt === undefined
		? `${what} Another model goes on until it ends.`
		: `${what} It ends ${ending(info.resetsAt * 1000, now)}. Another model goes on until then.`;
}

/** What Claude Code said instead of an answer: `text`, of kind `error`. */
export function troubleOf(
	error: SDKAssistantMessageError,
	text: string,
	limit: SDKRateLimitInfo | undefined,
	now: number,
): Trouble {
	if (error === "authentication_failed") return new Trouble(NOT_SIGNED_IN);
	if (error === "rate_limit" && limit?.status === "rejected") return new Trouble(limited(limit, now));
	return new Trouble(text === "" ? `Claude Code gave no answer (${error}).` : text);
}
