// The line of waiting messages: which are a person's own to change, and how one gets another place in it. Pi places them
// from the first to the last (Durable's inbox), so the order of the list is the order the agent gets them in.
import type { PersonId } from "@earendil-works/pi-roam/v1";
import { drawnInput, inputAuthor } from "@earendil-works/pi-roam/v1/harness";

/** What is read of a message in Pi's inbox, on the worker and on the page alike. */
export type Item =
	| {
			readonly id: number;
			/** `steer`: for the agent's next step; `followUp`: for when it is done. */
			readonly mode: "steer" | "followUp";
			readonly entry?: { readonly kind: string; readonly data?: unknown };
	  }
	/** Nobody's message. */
	| { readonly id: number; readonly mode: "write" };

/** Whether `person` wrote it in a message field; what a page of a plugin sent for them has no words to change. */
export function isOwn(item: Item, person: PersonId): boolean {
	if (item.mode === "write" || drawnInput(item.entry) !== undefined) return false;
	const author = inputAuthor(item.entry);
	return author?.kind === "person" && author.person === person;
}

/** `person`'s messages that wait: for the end of the agent's work; with none under way, every one it didn't come to. */
export function waitingOf<I extends Item>(items: readonly I[], person: PersonId, works: boolean): readonly I[] {
	return items.filter((item) => isOwn(item, person) && (item.mode === "followUp" || !works));
}

/** `items` with the ones named in `order`, in that order, in the places they have together: all others stay. */
export function ordered<I extends Item>(items: readonly I[], order: readonly number[], person: PersonId): readonly I[] {
	const own = new Map(items.filter((item) => isOwn(item, person)).map((item) => [item.id, item]));
	const wanted = [...new Set(order)].flatMap((id) => own.get(id) ?? []);
	const named = new Set(wanted.map(({ id }) => id));
	const next = wanted.values();
	return items.map((item) => (named.has(item.id) ? (next.next().value ?? item) : item));
}

/** `ids` with `id` moved to the place `to`. */
export function moved(ids: readonly number[], id: number, to: number): readonly number[] {
	const rest = ids.filter((each) => each !== id);
	return [...rest.slice(0, to), id, ...rest.slice(to)];
}
