// How long a command may run: what holds in a session, and what one that names no limit, or too long a one, gets.
// Values in, values out.

/** In seconds: what a command gets that names none, and the most it may ask for. */
export type Limit = { readonly usual: number; readonly most: number };

const MINUTE = 60;

/** Where no other plugin says otherwise: a session a person began. */
export const ANYWHERE: Limit = { usual: 10 * MINUTE, most: 60 * MINUTE };

/** What holds where several have a say: the shortest of each. */
export const strictest = (all: readonly Limit[]): Limit => {
	if (all.length === 0) return ANYWHERE;
	const most = Math.min(...all.map((one) => one.most));
	return { usual: Math.min(most, ...all.map((one) => one.usual)), most };
};

export type Verdict =
	| { readonly kind: "runs"; readonly seconds: number }
	| { readonly kind: "refused"; readonly why: string };

/** Whether a command that asks for `asked` seconds runs, and for how long at most. */
export function verdictOn(asked: unknown, limit: Limit): Verdict {
	if (asked === undefined || asked === null) return { kind: "runs", seconds: limit.usual };
	// Pi says itself what is wrong with one that is no time.
	if (typeof asked !== "number" || !(asked > 0) || asked <= limit.most)
		return { kind: "runs", seconds: asked as number };
	return {
		kind: "refused",
		why: `a command may run ${inWords(limit.most)} here at most, and this one asks for ${inWords(asked)}. ${ELSEWHERE}`,
	};
}

/** Where what has to run longer belongs. */
export const ELSEWHERE =
	"Give it a shorter `timeout` (seconds) or less to do at once. What must keep running (a dev server) belongs in one of \
Pi's terminals, or in the background with its output in a file (`command > file 2>&1 &`).";

/** What the agent is told of a command that its limit ended. `left`: how many processes of it were ended after it. */
export const ended = (seconds: number, left: number): string =>
	`Ended at its limit of ${inWords(seconds)}, with everything it had started${left === 0 ? "" : ` (${left} ${left === 1 ? "process was" : "processes were"} left behind)`}. \
Don't run it again as it is: find out why it doesn't end, or go another way. ${ELSEWHERE}`;

/** `90 seconds`, `5 minutes`. */
export function inWords(seconds: number): string {
	if (seconds < 2 * MINUTE) return `${Math.round(seconds * 10) / 10} seconds`;
	return `${Math.round(seconds / 6) / 10} minutes`;
}

/** What every agent is told at the start, so that no limit comes as a surprise. */
export const told = ({ usual, most }: Limit): string =>
	`Every bash command here ends by itself, with all it started: after ${inWords(usual)}, or after its own \`timeout\` in seconds, \
${inWords(most)} at most. While one runs you read no message, so keep them short.`;
