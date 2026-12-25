// Which decisions' cards stand on the page, and which of them are in sight: for the way back to one that isn't.
import { useSyncExternalStore } from "react";

type Card = { readonly element: HTMLElement; inSight: boolean };
const cards = new Map<string, Card>();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => {
	version++;
	for (const listener of listeners) listener();
};

const keyOf = (list: string, decision: number) => `${list}/${decision}`;

/** `element` is the card of an open decision, until what this answers is called. */
export function stands(list: string, decision: number, element: HTMLElement): () => void {
	const key = keyOf(list, decision);
	const card: Card = { element, inSight: true };
	cards.set(key, card);
	const observer = new IntersectionObserver(([entry]) => {
		card.inSight = entry?.isIntersecting === true;
		changed();
	});
	observer.observe(element);
	changed();
	return () => {
		observer.disconnect();
		if (cards.get(key) === card) cards.delete(key);
		changed();
	};
}

/** The card of a decision, as long as the page has it. */
export const cardOf = (list: string, decision: number): HTMLElement | undefined =>
	cards.get(keyOf(list, decision))?.element;

/** Those of `decisions` whose card can't be seen. */
export function useOutOfSight<T extends { readonly id: number }>(list: string, decisions: readonly T[]): readonly T[] {
	useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		() => version,
	);
	return decisions.filter(({ id }) => cards.get(keyOf(list, id))?.inSight !== true);
}
