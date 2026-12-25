// What was asked about a conversation's latest answer, so that no look at it is paid for twice: by the words on the page,
// not their order, which changes with every scroll and window. Pure, so tests read it without a session.
import type { Action } from "./contract.ts";

/** How often a model is asked about one answer, by however many pages: something to press can come in after it. */
export const ASKS_MAX = 3;

/** One request: the labels there were, and the one it chose, `null` for none. A request that fails chose none. */
export type Choice = { readonly labels: ReadonlySet<string>; readonly press: Promise<string | null> };

/**
 * The place in `actions` of what is to be pressed by the `picks` so far, `null` for nothing; `undefined` where only
 * another request can tell.
 */
export async function pickedFrom(
	picks: readonly Choice[],
	actions: readonly Pick<Action, "label">[],
): Promise<number | null | undefined> {
	const pressed = await Promise.all(picks.map(({ press }) => press));
	for (const press of pressed.reverse()) {
		const at = press === null ? -1 : actions.findIndex(({ label }) => label === press);
		if (at >= 0) return at;
	}
	const known = picks.some(({ labels }) => actions.every(({ label }) => labels.has(label)));
	return known || picks.length >= ASKS_MAX ? null : undefined;
}
